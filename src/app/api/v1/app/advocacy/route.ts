import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  AdvocacyError,
  endorseCampaign,
  endorseCampaignAsAlumni,
  getIssue,
  listCampaigns,
  listIssues,
  takeIssueAction,
  withdrawAlumniEndorsement,
  withdrawEndorsement,
} from "@/lib/services/advocacy-service";
import { endorsementSchema, issueActionSchema } from "@/lib/validations/patron-portal";
import {
  ISSUE_ACTIONS,
  ISSUE_STAGES,
  campaignStatusLabel,
  issueActionLabel,
  issueCategoryLabel,
  issueStatusLabel,
} from "@/lib/patron-portal-options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Advocacy, for the people who back it: graduates co-sign campaigns;
 * patrons endorse them, and take action on accessibility issues the
 * association has raised with the university. ?issue=<id> gives one issue
 * in full, with the actions patrons have taken on it.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  if (actor.audience === "MEMBER") return appError("Advocacy backing is for graduates and patrons.", 403, "wrong_portal");

  const issueId = request.nextUrl.searchParams.get("issue");
  if (issueId) {
    if (actor.audience !== "PATRON") return appError("Issues are for patrons.", 403, "wrong_portal");
    const issue = await getIssue(issueId);
    if (!issue) return appError("That issue couldn't be found.", 404, "not_found");
    return appJson({
      issue: {
        id: issue.id,
        title: issue.title,
        summary: issue.summary,
        category: issueCategoryLabel(issue.category),
        location: issue.location,
        status: issue.status,
        statusLabel: issueStatusLabel(issue.status),
        stages: ISSUE_STAGES.map((s) => ({ value: s.value, label: s.label })),
        reportedOn: issue.reportedOn.toISOString(),
        resolvedAt: issue.resolvedAt?.toISOString() ?? null,
        resolutionNote: issue.resolutionNote,
        canAct: issue.status !== "RESOLVED",
        actionTypes: ISSUE_ACTIONS.map((a) => ({ value: a.value, label: a.label })),
        actions: issue.actions.map((a) => ({
          id: a.id,
          by: [a.patron.title, a.patron.fullName].filter(Boolean).join(" "),
          byYou: a.patron.id === actor.patron.id,
          type: issueActionLabel(a.type),
          message: a.message,
          createdAt: a.createdAt.toISOString(),
        })),
      },
    });
  }

  const patron = actor.audience === "PATRON";
  const [campaigns, issues] = await Promise.all([
    listCampaigns(patron ? { patronId: actor.patron.id } : { alumniId: actor.alumni.id }),
    patron ? listIssues() : Promise.resolve([]),
  ]);
  return appJson({
    side: patron ? "patron" : "alumni",
    campaigns: campaigns.map((c) => ({
      id: c.id,
      title: c.title,
      summary: c.summary,
      details: c.details,
      initiatedBy: c.initiatedBy,
      targetBody: c.targetBody,
      status: c.status,
      statusLabel: campaignStatusLabel(c.status),
      open: c.status === "ACTIVE",
      endorsementCount: c.endorsementCount,
      endorsedByMe: c.endorsedByMe,
    })),
    issues: issues.map((i) => ({
      id: i.id,
      title: i.title,
      category: issueCategoryLabel(i.category),
      location: i.location,
      statusLabel: issueStatusLabel(i.status),
      resolved: i.status === "RESOLVED",
      reportedOn: i.reportedOn.toISOString(),
      actionCount: i._count.actions,
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  if (actor.audience === "MEMBER") return appError("Advocacy backing is for graduates and patrons.", 403, "wrong_portal");
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const campaignId = typeof body.campaignId === "string" ? body.campaignId : "";

  try {
    if (body.action === "endorse" && campaignId) {
      const parsed = endorsementSchema.safeParse({ comment: typeof body.comment === "string" ? body.comment : "" });
      if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
      const comment = parsed.data.comment?.trim() ? parsed.data.comment.trim() : null;
      if (actor.audience === "PATRON") await endorseCampaign({ campaignId, patron: actor.patron, comment });
      else await endorseCampaignAsAlumni({ campaignId, alumni: actor.alumni, comment });
      return appJson({ message: actor.audience === "PATRON" ? "Endorsed. Thank you." : "Co-signed. Thank you." });
    }
    if (body.action === "withdraw" && campaignId) {
      if (actor.audience === "PATRON") await withdrawEndorsement({ campaignId, patronId: actor.patron.id });
      else await withdrawAlumniEndorsement({ campaignId, alumniId: actor.alumni.id });
      return appJson({ message: "Your name has been taken off." });
    }
    if (body.action === "issue-action" && actor.audience === "PATRON" && typeof body.issueId === "string") {
      const parsed = issueActionSchema.safeParse({ type: body.type, message: body.message });
      if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
      const limit = await checkRateLimit(`patron-issue-action:${actor.patron.id}`, { max: 20, windowSeconds: 3600 });
      if (!limit.allowed) return appError("Please wait a while and try again.", 429, "rate_limited");
      await takeIssueAction({ issueId: body.issueId, patron: actor.patron, ...parsed.data });
      return appJson({ message: "Sent. The executive has been told what you've done." });
    }
  } catch (err) {
    if (err instanceof AdvocacyError) return appError(err.message, 409, "cannot_change");
    throw err;
  }
  return appError("What should happen?", 400);
}
