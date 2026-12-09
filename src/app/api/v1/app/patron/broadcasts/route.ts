import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { createBroadcast, listBroadcastsForPatron, withdrawBroadcast } from "@/lib/services/broadcast-service";
import { broadcastSchema } from "@/lib/validations/patron-portal";
import { PATRON_BROADCAST_AUDIENCES, broadcastAudienceLabel } from "@/lib/patron-portal-options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A patron's broadcasts to the members: the ones sent so far, writing a new
 * one (which the executive reviews before it goes out), and withdrawing
 * one that hasn't been reviewed yet.
 */
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** The app writes plain text; the broadcast is stored as the website's editor would have it. */
function paragraphs(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const rows = await listBroadcastsForPatron(auth.actor.patron.id);
  return appJson({
    audiences: PATRON_BROADCAST_AUDIENCES.map((a) => ({ value: a.value, label: a.label, description: a.description })),
    broadcasts: rows.map((b) => ({
      id: b.id,
      subject: b.subject,
      audience: broadcastAudienceLabel(b.audience),
      status: b.status,
      statusLabel: b.status === "APPROVED" ? "Sent" : b.status === "REJECTED" ? "Not sent" : "Waiting for the executive",
      reviewNote: b.reviewNote,
      canWithdraw: b.status === "PENDING",
      createdAt: b.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const { patron } = auth.actor;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  if (body.action === "withdraw" && typeof body.id === "string") {
    const done = await withdrawBroadcast({ patronId: patron.id, broadcastId: body.id });
    if (!done) return appError("That broadcast has already been reviewed.", 409, "cannot_withdraw");
    return appJson({ message: "Withdrawn." });
  }
  if (body.action === "send") {
    const parsed = broadcastSchema.safeParse({
      audience: body.audience,
      subject: body.subject,
      bodyHtml: paragraphs(typeof body.message === "string" ? body.message : ""),
      sendEmail: body.sendEmail === true,
      postToPortal: body.postToPortal === true,
    });
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      const { bodyHtml, ...rest } = errors;
      return appFieldErrors(bodyHtml ? { ...rest, message: bodyHtml } : rest);
    }
    const limit = await checkRateLimit(`patron-broadcast:${patron.id}`, { max: 10, windowSeconds: 24 * 3600 });
    if (!limit.allowed) return appError("You've sent several broadcasts today. Please try again tomorrow.", 429, "rate_limited");
    await createBroadcast({ patron, ...parsed.data, attachment: null });
    return appJson({ message: "Sent to the executive. They'll review it before it goes out." });
  }
  return appError("What should happen?", 400);
}
