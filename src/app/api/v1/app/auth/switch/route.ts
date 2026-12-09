import { type NextRequest } from "next/server";
import { z } from "zod";
import { appError, appJson, requireAppActor } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { switchDevicePortal } from "@/lib/services/app-portal-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  audience: z.enum(["MEMBER", "ALUMNI", "PATRON"], { message: "Choose a portal." }),
});

/**
 * Moving this phone to another of the person's portals - from the Student
 * Portal to the Alumni Portal, say - without signing in again. Only to a
 * portal the person proved at sign-in, or the other record of the same
 * account (see app-portal-service).
 *
 * Answers with the new identity and an access token. The phone keeps its
 * refresh token, which now refreshes into the new portal.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return appError(parsed.error.issues[0]?.message ?? "Choose a portal.", 400);

  const limit = await checkRateLimit(`app-switch:${auth.actor.deviceId}`, { max: 30, windowSeconds: 600 });
  if (!limit.allowed) return appError("Too many switches in a short time. Please wait a moment.", 429, "rate_limited");

  const outcome = await switchDevicePortal(auth.actor.deviceId, parsed.data.audience);
  if (!outcome.ok) return appError(outcome.error, outcome.status, "cannot_switch");

  return appJson({
    identity: { audience: outcome.portal.audience, label: outcome.portal.label, id: outcome.portal.id, name: outcome.portal.name },
    accessToken: outcome.accessToken,
    expiresInSeconds: outcome.expiresInSeconds,
    deviceId: outcome.deviceId,
  });
}
