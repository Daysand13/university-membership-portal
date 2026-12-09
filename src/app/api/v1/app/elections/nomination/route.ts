import { type NextRequest } from "next/server";
import { PaidDocumentKind } from "@/generated/prisma/client";
import { appError, appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { db } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { getBallotPaper, getCurrentPublishedElection, getMemberCandidacy, nominateForElection } from "@/lib/services/election-service";
import { getCurrentAcademicYear, hasPaidDuesForYear } from "@/lib/services/dues-service";
import { formatCedis, hasPaidFor } from "@/lib/services/document-purchase-service";
import { adoptBarrierEvidenceUpload, EnrollmentUploadError } from "@/lib/services/enrollment-upload-service";
import { buildPublicUrl } from "@/lib/storage/r2";
import { nominationSchema } from "@/lib/validations/elections";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Standing for office from the app: where the student stands (dues, the
 * window, a form bought per post), and putting their name forward. The
 * same checks as the website's nomination page; voting itself stays at the
 * Electoral Commission's polling terminal.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "MEMBER");
  if ("response" in auth) return auth.response;
  const { member } = auth.actor;

  const election = await getCurrentPublishedElection();
  if (!election) return appJson({ election: null });

  const owner = { kind: "member" as const, id: member.id, email: member.email };
  const [positions, candidacy, duesPaid, hasPortalCv, formsPaidFor] = await Promise.all([
    getBallotPaper(election.id),
    getMemberCandidacy(election.id, member.id),
    hasPaidDuesForYear(member.id, getCurrentAcademicYear()),
    hasPaidFor(owner, PaidDocumentKind.CV),
    db.documentPurchase.findMany({
      where: { memberId: member.id, kind: PaidDocumentKind.NOMINATION_FORM, status: "SUCCESS", positionId: { not: null } },
      select: { positionId: true },
    }),
  ]);
  const paid = new Set(formsPaidFor.map((row) => row.positionId));
  const now = new Date();
  const open =
    (!election.nominationStart || now >= election.nominationStart) &&
    (!election.nominationEnd || now <= election.nominationEnd) &&
    positions.length > 0;

  return appJson({
    election: {
      id: election.id,
      title: election.title,
      noticeText: election.noticeText,
      nominationStart: election.nominationStart?.toISOString() ?? null,
      nominationEnd: election.nominationEnd?.toISOString() ?? null,
    },
    open,
    duesPaid,
    academicYear: getCurrentAcademicYear(),
    hasPortalCv,
    positions: positions.map((p) => ({
      id: p.id,
      title: p.title,
      fee: formatCedis(p.nominationFeePesewas),
      free: p.nominationFeePesewas === 0,
      paid: paid.has(p.id),
    })),
    candidacy: candidacy
      ? { position: candidacy.position, status: candidacy.status, reviewNote: candidacy.reviewNote }
      : null,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "MEMBER");
  if ("response" in auth) return auth.response;
  const { member } = auth.actor;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  const election = await getCurrentPublishedElection();
  if (!election) return appError("No election is open right now.", 409, "no_election");

  const limit = await checkRateLimit(`app-nominate:${member.id}`, { max: 10, windowSeconds: 3600 });
  if (!limit.allowed) return appError("Please wait a while and try again.", 429, "rate_limited");

  const parsed = nominationSchema.safeParse({
    positionId: typeof body.positionId === "string" ? body.positionId : "",
    manifesto: typeof body.manifesto === "string" ? body.manifesto : "",
    supportingChoice: typeof body.supportingChoice === "string" ? body.supportingChoice : "none",
  });
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);

  let supportingUrl: string | null = null;
  if (parsed.data.supportingChoice === "upload") {
    try {
      const upload = await adoptBarrierEvidenceUpload(typeof body.supportingToken === "string" ? body.supportingToken : "");
      if (upload) supportingUrl = buildPublicUrl(upload.objectKey);
    } catch (err) {
      if (err instanceof EnrollmentUploadError) return appFieldErrors({ supportingUrl: [err.message] });
      throw err;
    }
    if (!supportingUrl) return appFieldErrors({ supportingUrl: ["Attach the document or picture"] });
  }
  const usedPortalCv = parsed.data.supportingChoice === "portal-cv";
  if (usedPortalCv && !(await hasPaidFor({ kind: "member", id: member.id, email: member.email }, PaidDocumentKind.CV))) {
    return appError("Your CV from the CV builder isn't paid for yet, so it can't be attached. Attach a file instead, or buy it.", 409, "cv_unpaid");
  }
  if (parsed.data.supportingChoice === "none") return appFieldErrors({ supportingChoice: ["Attach your CV or another document"] });

  const result = await nominateForElection({
    electionId: election.id,
    memberId: member.id,
    positionId: parsed.data.positionId,
    manifesto: parsed.data.manifesto,
    supporting: { url: usedPortalCv ? null : supportingUrl, name: usedPortalCv ? "Portal CV" : "Attachment", usedPortalCv },
  });
  if (!result.ok) return appError(result.error, 409, "cannot_nominate");
  return appJson({ message: "The Electoral Commission has it. You will hear from them once they have decided." });
}
