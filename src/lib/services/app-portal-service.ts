import "server-only";
import { db } from "@/lib/db";
import type { AppAudience, MobileDevice, Prisma } from "@/generated/prisma/client";
import { createAccessToken } from "@/lib/auth/app-token";
import { LABELS } from "@/lib/services/app-auth-service";

/**
 * The portals one person holds, and moving between them on a phone without
 * signing in again.
 *
 * Somebody can be a student and a graduate at once (the same account,
 * `userId`), and the same email and password can open a patron's record
 * too. Proving the password once, at sign-in, is enough: what it proved is
 * kept on the phone's sign-in (`linkedIdentities`) and is all a switch may
 * move to. A student and a graduate record of the same account count as
 * proved together, as the website's own unified sign-in treats them, so a
 * phone signed in before linkedIdentities was kept can switch between them
 * too.
 *
 * A switch changes which portal the phone's sign-in is for and hands back
 * a new access token. The refresh token stays as it is: no new credential
 * was proven, and rotating it would turn a refresh already on its way into
 * what looks like a stolen token.
 */

export interface LinkedIdentity {
  audience: AppAudience;
  id: string;
}

export interface Portal {
  audience: AppAudience;
  label: string;
  id: string;
  name: string;
  photoUrl: string | null;
  /** The unified account behind a student or graduate record, if any. */
  userId: string | null;
}

const ORDER: Record<AppAudience, number> = { MEMBER: 0, ALUMNI: 1, PATRON: 2 };
const AUDIENCES = new Set<AppAudience>(["MEMBER", "ALUMNI", "PATRON"]);

export function linkedFrom(value: Prisma.JsonValue | null | undefined): LinkedIdentity[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const { audience, id } = entry as Record<string, unknown>;
    return typeof id === "string" && AUDIENCES.has(audience as AppAudience) ? [{ audience: audience as AppAudience, id }] : [];
  });
}

export function deviceSubject(device: Pick<MobileDevice, "audience" | "memberId" | "alumniProfileId" | "patronId">): LinkedIdentity | null {
  const id = device.audience === "MEMBER" ? device.memberId : device.audience === "ALUMNI" ? device.alumniProfileId : device.patronId;
  return id ? { audience: device.audience, id } : null;
}

/** A portal as it stands now, or null if that record is no longer active. */
async function describe(identity: LinkedIdentity): Promise<Portal | null> {
  if (identity.audience === "MEMBER") {
    const m = await db.member.findUnique({
      where: { id: identity.id },
      select: { id: true, firstName: true, lastName: true, status: true, profileImageUrl: true, userId: true },
    });
    if (m?.status !== "ACTIVE") return null;
    return {
      audience: "MEMBER",
      label: LABELS.MEMBER,
      id: m.id,
      name: [m.firstName, m.lastName].filter(Boolean).join(" "),
      photoUrl: m.profileImageUrl,
      userId: m.userId,
    };
  }
  if (identity.audience === "ALUMNI") {
    const a = await db.alumniProfile.findUnique({
      where: { id: identity.id },
      select: { id: true, fullName: true, status: true, profileImageUrl: true, userId: true },
    });
    if (a?.status !== "ACTIVE") return null;
    return { audience: "ALUMNI", label: LABELS.ALUMNI, id: a.id, name: a.fullName, photoUrl: a.profileImageUrl, userId: a.userId };
  }
  const p = await db.patronProfile.findUnique({
    where: { id: identity.id },
    select: { id: true, title: true, fullName: true, status: true },
  });
  if (p?.status !== "APPROVED") return null;
  return {
    audience: "PATRON",
    label: LABELS.PATRON,
    id: p.id,
    name: [p.title, p.fullName].filter(Boolean).join(" "),
    photoUrl: null,
    userId: null,
  };
}

/** The student and graduate records of the same account as these. */
async function sameAccount(identities: LinkedIdentity[]): Promise<LinkedIdentity[]> {
  const described = await Promise.all(identities.filter((i) => i.audience !== "PATRON").map(describe));
  const userIds = [...new Set(described.map((p) => p?.userId).filter((u): u is string => Boolean(u)))];
  if (userIds.length === 0) return [];
  const [members, alumni] = await Promise.all([
    db.member.findMany({ where: { userId: { in: userIds }, status: "ACTIVE" }, select: { id: true } }),
    db.alumniProfile.findMany({ where: { userId: { in: userIds }, status: "ACTIVE" }, select: { id: true } }),
  ]);
  return [
    ...members.map((m) => ({ audience: "MEMBER" as const, id: m.id })),
    ...alumni.map((a) => ({ audience: "ALUMNI" as const, id: a.id })),
  ];
}

/** Every portal this phone's sign-in may be, the current one included, each still active. */
export async function portalsForDevice(
  device: Pick<MobileDevice, "audience" | "memberId" | "alumniProfileId" | "patronId" | "linkedIdentities">,
): Promise<Portal[]> {
  const current = deviceSubject(device);
  const proven = [...(current ? [current] : []), ...linkedFrom(device.linkedIdentities)];
  const all = [...proven, ...(await sameAccount(proven))];

  const seen = new Set<string>();
  const unique = all.filter((i) => {
    const key = `${i.audience}:${i.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const portals = (await Promise.all(unique.map(describe))).filter((p): p is Portal => p !== null);
  // One of each kind: should a person somehow hold two student records, the
  // one this phone is signed in as wins, then whichever was proven first.
  const byAudience = new Map<AppAudience, Portal>();
  for (const portal of portals) {
    const existing = byAudience.get(portal.audience);
    if (!existing || (current && portal.id === current.id)) byAudience.set(portal.audience, portal);
  }
  return [...byAudience.values()].sort((a, b) => ORDER[a.audience] - ORDER[b.audience]);
}

export type SwitchOutcome =
  | { ok: true; portal: Portal; accessToken: string; expiresInSeconds: number; deviceId: string }
  | { ok: false; error: string; status: number };

/** Moves this phone's sign-in to another of the person's portals. */
export async function switchDevicePortal(deviceId: string, audience: AppAudience): Promise<SwitchOutcome> {
  const device = await db.mobileDevice.findUnique({ where: { id: deviceId } });
  if (!device || device.revokedAt) return { ok: false, error: "This phone has been signed out.", status: 401 };

  const portals = await portalsForDevice(device);
  const target = portals.find((p) => p.audience === audience);
  if (!target) return { ok: false, error: "You don't have access to that portal.", status: 403 };

  // Updated only if the row is still exactly as read, so a sign-out (or a
  // second switch) at the same moment can't be undone by this one.
  const moved = await db.mobileDevice.updateMany({
    where: { id: device.id, revokedAt: null, audience: device.audience, refreshTokenHash: device.refreshTokenHash },
    data: {
      audience: target.audience,
      memberId: target.audience === "MEMBER" ? target.id : null,
      alumniProfileId: target.audience === "ALUMNI" ? target.id : null,
      patronId: target.audience === "PATRON" ? target.id : null,
      linkedIdentities: portals.map((p) => ({ audience: p.audience, id: p.id })),
      lastSeenAt: new Date(),
    },
  });
  if (moved.count !== 1) return { ok: false, error: "Something changed while switching. Please try again.", status: 409 };

  return {
    ok: true,
    portal: target,
    accessToken: await createAccessToken({ subject: target.id, audience: target.audience, deviceId: device.id }),
    expiresInSeconds: 15 * 60,
    deviceId: device.id,
  };
}
