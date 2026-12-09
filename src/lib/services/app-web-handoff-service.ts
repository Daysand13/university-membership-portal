import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { AppAudience } from "@/generated/prisma/client";

/**
 * Opening a website page inside the app, already signed in.
 *
 * The app holds app tokens, not website cookies, so a page it shows would
 * otherwise ask the person to sign in again. Instead the app asks for a
 * pass (createHandoff, behind its own sign-in), and the page it opens
 * redeems it at /app-open (redeemHandoff), which sets an ordinary website
 * session and goes on to the page.
 *
 * What keeps that safe:
 *  - a pass is 32 random bytes, kept only as a hash;
 *  - it works once, and only within a minute of being issued;
 *  - it carries the same person the app's own token named, so it can't
 *    reach anybody else's account;
 *  - the website session it starts is short (two hours) and lasts only as
 *    long as the app's page is open - nothing stays signed in on the phone.
 */

export const HANDOFF_TTL_MS = 60_000;
/** How long a website session opened from the app lasts, at most. */
export const IN_APP_SESSION_SECONDS = 2 * 60 * 60;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Whether a path is somewhere the app may open: a path on this site, not a
 * full address, not another host ("//evil.example"), and not the handoff
 * itself (a pass that opens a pass).
 */
export function isOpenablePath(path: unknown): path is string {
  if (typeof path !== "string" || path.length === 0 || path.length > 500) return false;
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return false;
  if (/[\u0000-\u001f\s]/.test(path)) return false;
  if (path.startsWith("/app-open") || path.startsWith("/api/v1/app/web-session")) return false;
  try {
    // Parsed against a dummy origin, it must stay on that origin.
    return new URL(path, "https://assn.invalid").origin === "https://assn.invalid";
  } catch {
    return false;
  }
}

export async function createHandoff(params: {
  audience: AppAudience;
  subjectId: string;
  deviceId: string;
  path: string;
  now?: Date;
}): Promise<string> {
  const now = params.now ?? new Date();
  const token = randomBytes(32).toString("base64url");
  await db.appWebHandoff.create({
    data: {
      tokenHash: hash(token),
      audience: params.audience,
      subjectId: params.subjectId,
      deviceId: params.deviceId,
      path: params.path,
      expiresAt: new Date(now.getTime() + HANDOFF_TTL_MS),
    },
  });
  // Tidy as we go: passes a day past their minute are of no use to anybody.
  await db.appWebHandoff.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 24 * 3600 * 1000) } } }).catch(() => undefined);
  return token;
}

/**
 * Spends a pass. Null for one that doesn't exist, has expired or was used
 * already - the update only succeeds for the first caller.
 */
export async function redeemHandoff(token: unknown, now: Date = new Date()) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const tokenHash = hash(token);
  const claimed = await db.appWebHandoff.updateMany({
    where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (claimed.count !== 1) return null;
  return db.appWebHandoff.findUnique({ where: { tokenHash }, select: { audience: true, subjectId: true, deviceId: true, path: true } });
}
