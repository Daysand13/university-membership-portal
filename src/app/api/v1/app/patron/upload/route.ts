import { type NextRequest } from "next/server";
import { appError, appJson, requireAppAudience } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseEnrollmentTicketRequest, requestEnrollmentUpload } from "@/lib/services/enrollment-upload-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A ticket to upload a patron's document (or a broadcast's attachment) straight to storage. */
export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const limit = await checkRateLimit(`patron-upload:${auth.actor.patron.id}`, { max: 40, windowSeconds: 3600 });
  if (!limit.allowed) return appError("You've uploaded a lot of files in a short time. Please wait a while and try again.", 429, "rate_limited");

  const input = parseEnrollmentTicketRequest(await request.json().catch(() => null), ["patron-document"]);
  if (!input) return appError("That upload request was incomplete. Please attach the file again.", 400);
  try {
    const ticket = await requestEnrollmentUpload(input);
    if (!ticket.ok) return appError(ticket.error, 400, "upload_refused");
    return appJson(ticket.mode === "upload" ? { mode: "upload", uploadUrl: ticket.uploadUrl, token: ticket.token } : { mode: "skip" });
  } catch (err) {
    console.error("[app-patron-upload]", err);
    return appError("We couldn't start the upload. Please try again.", 500);
  }
}
