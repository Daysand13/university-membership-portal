import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { createSessionToken } from "@/lib/auth/session";
import { MEMBER_SESSION_COOKIE } from "@/lib/auth/member";
import { ALUMNI_SESSION_COOKIE } from "@/lib/auth/alumni";
import { PATRON_SESSION_COOKIE } from "@/lib/auth/patron";
import { USER_SESSION_COOKIE } from "@/lib/auth/user";
import { IN_APP_SESSION_SECONDS, redeemHandoff } from "@/lib/services/app-web-handoff-service";
import { portalsForDevice, type Portal } from "@/lib/services/app-portal-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Where a page the app opens begins: spends the one-time pass, starts a
 * website session for the same person, and goes on to the page.
 *
 * Signed in to every portal the phone may switch to, not only the one it
 * is in, and to the person's unified account where they have one: a
 * student who is also a graduate can go from a student page to an alumni
 * page, or to the website's own portal switcher, without being asked to
 * sign in. Never to the admin pages: those need the admin's own sign-in.
 *
 * The cookie it sets has no lifetime of its own, so it ends with the app's
 * page; the session inside it ends after two hours regardless. The pass is
 * in this address, so the response tells the browser not to pass the
 * address on, and not to keep the page.
 */

const COOKIE = { MEMBER: MEMBER_SESSION_COOKIE, ALUMNI: ALUMNI_SESSION_COOKIE, PATRON: PATRON_SESSION_COOKIE } as const;
const TYPE = { MEMBER: "member", ALUMNI: "alumni", PATRON: "patron" } as const;

function expired(): NextResponse {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Link expired</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#14153d;line-height:1.5}</style></head>
<body><h1>This link has expired</h1><p>Links from the ASSN app work once, for a minute. Go back in the app and open the page again.</p></body></html>`;
  return new NextResponse(html, {
    status: 410,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

async function stillActive(audience: keyof typeof COOKIE, id: string): Promise<boolean> {
  if (audience === "MEMBER") return (await db.member.findUnique({ where: { id }, select: { status: true } }))?.status === "ACTIVE";
  if (audience === "ALUMNI") return (await db.alumniProfile.findUnique({ where: { id }, select: { status: true } }))?.status === "ACTIVE";
  return (await db.patronProfile.findUnique({ where: { id }, select: { status: true } }))?.status === "APPROVED";
}

export async function GET(request: NextRequest) {
  const pass = await redeemHandoff(request.nextUrl.searchParams.get("t"));
  if (!pass || !(await stillActive(pass.audience, pass.subjectId))) return expired();

  // The phone's other portals, each still active. The one the pass names
  // is always included, even if the phone has since switched away from it.
  const device = await db.mobileDevice.findUnique({ where: { id: pass.deviceId } });
  const others: Portal[] = device && !device.revokedAt ? await portalsForDevice(device) : [];
  const sessions = new Map<string, { audience: keyof typeof COOKIE; id: string }>([
    [pass.audience, { audience: pass.audience, id: pass.subjectId }],
  ]);
  for (const portal of others) if (!sessions.has(portal.audience)) sessions.set(portal.audience, portal);
  const userId = others.find((p) => p.userId)?.userId ?? null;

  const cookie = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    // No maxAge: gone when the app's page closes.
  };
  const response = NextResponse.redirect(new URL(pass.path, request.nextUrl.origin), 303);
  for (const { audience, id } of sessions.values()) {
    response.cookies.set(COOKIE[audience], await createSessionToken({ sub: id, type: TYPE[audience] }, IN_APP_SESSION_SECONDS), cookie);
  }
  if (userId) {
    response.cookies.set(USER_SESSION_COOKIE, await createSessionToken({ sub: userId, type: "user" }, IN_APP_SESSION_SECONDS), cookie);
  }
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
