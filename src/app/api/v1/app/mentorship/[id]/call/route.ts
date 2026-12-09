import { type NextRequest } from "next/server";
import { appError, appJson, requireAppActor } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { getMentorshipForMentor, getMentorshipForStudent, MentorshipError, studentName } from "@/lib/services/mentorship-service";
import { callCheckIn, joinMentorshipCall, leaveMentorshipCall, liveMentorshipCall } from "@/lib/services/mentorship-call-service";
import { whoIsIn } from "@/lib/mentorship-call";
import { meetingFor } from "@/lib/server/meeting";
import { formatFullName } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A mentorship call in the app's own call screen. GET gives the meeting
 * (the same JaaS room and pass the website's call page uses); POST says
 * the person joined, is still there, or left, so the other one is told
 * they're waiting and the call's length is recorded.
 */

async function load(request: NextRequest, id: string) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth;
  const { actor } = auth;
  if (actor.audience === "PATRON") return { response: appError("Calls are for mentors and their students.", 403, "wrong_portal") };
  if (actor.audience === "MEMBER") {
    const mentorship = await getMentorshipForStudent({ memberId: actor.member.id, id });
    if (!mentorship) return { response: appError("That mentorship couldn't be found.", 404, "not_found") };
    return {
      side: "student" as const,
      actorId: actor.member.id,
      mentorship,
      me: { id: `member-${actor.member.id}`, name: formatFullName(actor.member.firstName, actor.member.middleName, actor.member.lastName) },
      otherName: mentorship.alumni.fullName,
      otherPhotoUrl: mentorship.alumni.profileImageUrl,
    };
  }
  const mentorship = await getMentorshipForMentor({ alumniId: actor.alumni.id, id });
  if (!mentorship) return { response: appError("That mentorship couldn't be found.", 404, "not_found") };
  return {
    side: "mentor" as const,
    actorId: actor.alumni.id,
    mentorship,
    me: { id: `alumni-${actor.alumni.id}`, name: actor.alumni.fullName },
    otherName: studentName(mentorship.member),
    otherPhotoUrl: mentorship.member.profileImageUrl,
  };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await load(request, id);
  if ("response" in ctx) return ctx.response;
  if (ctx.mentorship.status !== "ACTIVE") return appError("This mentorship has ended, so its calls have ended too.", 409, "ended");

  const [meeting, live] = await Promise.all([
    meetingFor({ mentorshipId: id, user: ctx.me, moderator: ctx.side === "mentor" }),
    liveMentorshipCall(id),
  ]);
  const present = live ? whoIsIn(live) : null;
  return appJson({
    side: ctx.side,
    displayName: ctx.me.name,
    otherName: ctx.otherName,
    otherPhotoUrl: ctx.otherPhotoUrl,
    otherIsWaiting: present ? (ctx.side === "student" ? present.mentor : present.student) : false,
    meeting: { domain: meeting.domain, scriptUrl: meeting.scriptUrl, roomName: meeting.roomName, jwt: meeting.jwt },
  });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await load(request, id);
  if ("response" in ctx) return ctx.response;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const callId = typeof body.callId === "string" ? body.callId : "";

  if (body.action === "join") {
    const limit = await checkRateLimit(`call-join:${ctx.side}:${ctx.actorId}`, { max: 40, windowSeconds: 3600 });
    if (!limit.allowed) return appError("You've joined a lot of calls in a short time. Please wait a few minutes.", 429, "rate_limited");
    try {
      const joined = await joinMentorshipCall({
        mentorshipId: id,
        side: ctx.side,
        actorId: ctx.actorId,
        withVideo: body.withVideo === true,
        sessionId: typeof body.sessionId === "string" ? body.sessionId : null,
      });
      return appJson({ callId: joined.callId });
    } catch (err) {
      if (err instanceof MentorshipError) return appError(err.message, 409, "cannot_call");
      throw err;
    }
  }
  if (body.action === "checkin" && callId) {
    const result = await callCheckIn({ callId, side: ctx.side, actorId: ctx.actorId }).catch(() => ({ live: true }));
    return appJson(result);
  }
  if (body.action === "leave" && callId) {
    await leaveMentorshipCall({ callId, side: ctx.side, actorId: ctx.actorId }).catch(() => undefined);
    return appJson({});
  }
  return appError("What should happen to the call?", 400);
}
