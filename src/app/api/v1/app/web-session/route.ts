import { type NextRequest } from "next/server";
import { appError, appJson, actorId, requireAppActor } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { createHandoff, isOpenablePath } from "@/lib/services/app-web-handoff-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The address of a website page, opened signed in as the person asking.
 * See app-web-handoff-service for how the pass works and why it is safe.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;

  const body = (await request.json().catch(() => null)) as { path?: unknown } | null;
  const path = body?.path;
  if (!isOpenablePath(path)) return appError("That isn't a page on the association's website.", 400, "bad_path");

  const limit = await checkRateLimit(`app-web-session:${actor.deviceId}`, { max: 120, windowSeconds: 600 });
  if (!limit.allowed) return appError("Too many pages opened in a short time. Please wait a moment.", 429, "rate_limited");

  const token = await createHandoff({ audience: actor.audience, subjectId: actorId(actor), deviceId: actor.deviceId, path });
  const site = (process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") || request.nextUrl.origin);
  return appJson({ url: `${site}/app-open?t=${encodeURIComponent(token)}`, path });
}
