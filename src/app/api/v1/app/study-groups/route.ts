import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { studyGroupSchema } from "@/lib/validations/student-portal";
import {
  closeStudyGroup,
  createStudyGroup,
  joinStudyGroup,
  leaveStudyGroup,
  listStudyGroups,
  StudyGroupError,
} from "@/lib/services/study-group-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Study groups students run themselves: the list, and starting, joining, leaving or closing one. */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "MEMBER");
  if ("response" in auth) return auth.response;
  const groups = await listStudyGroups(auth.actor.member.id);
  return appJson({
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      focus: g.focus,
      description: g.description,
      meetingInfo: g.meetingInfo,
      startedBy: g.startedBy,
      memberCount: g.memberCount,
      hasJoined: g.hasJoined,
      isMine: g.isMine,
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "MEMBER");
  if ("response" in auth) return auth.response;
  const { member } = auth.actor;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const groupId = typeof body.groupId === "string" ? body.groupId : "";

  try {
    if (body.action === "create") {
      const parsed = studyGroupSchema.safeParse(body);
      if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
      const limit = await checkRateLimit(`study-group:${member.id}`, { max: 10, windowSeconds: 24 * 3600 });
      if (!limit.allowed) return appError("You've started several groups today. Please try again tomorrow.", 429, "rate_limited");
      const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
      await createStudyGroup({
        member,
        fields: { name: parsed.data.name, focus: parsed.data.focus, description: blank(parsed.data.description), meetingInfo: blank(parsed.data.meetingInfo) },
      });
      return appJson({ message: "Your group is up. Others can join it now." });
    }
    if (body.action === "join" && groupId) {
      await joinStudyGroup({ groupId, memberId: member.id });
      return appJson({ message: "You've joined." });
    }
    if (body.action === "leave" && groupId) {
      await leaveStudyGroup({ groupId, memberId: member.id });
      return appJson({ message: "You've left the group." });
    }
    if (body.action === "close" && groupId) {
      await closeStudyGroup({ groupId, memberId: member.id });
      return appJson({ message: "The group is closed." });
    }
  } catch (err) {
    if (err instanceof StudyGroupError) return appError(err.message, 409, "cannot_change");
    throw err;
  }
  return appError("What should happen?", 400);
}
