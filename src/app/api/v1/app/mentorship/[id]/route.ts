import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import {
  endMentorship,
  getMentorshipForMentor,
  getMentorshipForStudent,
  markMentorshipRead,
  MentorshipError,
  respondToMentorshipRequest,
  setSessionStatus,
  studentName,
} from "@/lib/services/mentorship-service";
import { mentorshipResponseSchema } from "@/lib/validations/student-portal";
import { listMentorshipCalls } from "@/lib/services/mentorship-call-service";
import { describeCallLength, isCallLive, whoIsIn } from "@/lib/mentorship-call";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One mentorship: the conversation, the booked sessions and the recent
 * calls. Found through the person asking, so nobody reads a conversation
 * that isn't theirs. Opening it marks it read, as on the website.
 *
 * Calls themselves happen on the website (callPath), where the meeting
 * runs; the app shows whether the other side is waiting in one.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  if (actor.audience === "PATRON") return appError("Mentorship is for students and graduates.", 403, "wrong_portal");
  const { id } = await params;

  const student = actor.audience === "MEMBER";
  const mentorship = student
    ? await getMentorshipForStudent({ memberId: actor.member.id, id })
    : await getMentorshipForMentor({ alumniId: actor.alumni.id, id });
  if (!mentorship) return appError("That mentorship couldn't be found.", 404, "not_found");

  if (student ? mentorship.unreadByStudent : mentorship.unreadByMentor) {
    await markMentorshipRead({ id, side: student ? "student" : "mentor", actorId: student ? actor.member.id : actor.alumni.id });
  }

  const now = new Date();
  const calls = await listMentorshipCalls(id, 10);
  const live = calls.find((call) => isCallLive(call, now));
  const otherName =
    "alumni" in mentorship ? mentorship.alumni.fullName : "member" in mentorship ? studentName(mentorship.member) : "";
  const otherPhotoUrl =
    "alumni" in mentorship ? mentorship.alumni.profileImageUrl : "member" in mentorship ? mentorship.member.profileImageUrl : null;
  const otherDetail =
    "alumni" in mentorship
      ? [mentorship.alumni.currentPosition ?? mentorship.alumni.profession, mentorship.alumni.currentOrganization, `Class of ${mentorship.alumni.graduationYear}`]
          .filter(Boolean)
          .join(" · ")
      : "member" in mentorship
        ? [mentorship.member.programme, mentorship.member.level].filter(Boolean).join(" · ")
        : "";

  return appJson({
    id: mentorship.id,
    side: student ? "student" : "mentor",
    status: mentorship.status,
    otherName,
    otherPhotoUrl,
    otherDetail,
    goals: mentorship.goals,
    messages: mentorship.messages.map((message) => ({
      id: message.id,
      mine: (message.sender === "STUDENT") === student,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    })),
    sessions: mentorship.sessions.map((session) => ({
      id: session.id,
      scheduledFor: session.scheduledFor.toISOString(),
      topic: session.topic,
      status: session.status,
    })),
    calls: calls.map((call) => ({
      id: call.id,
      mine: (call.startedBy === "STUDENT") === student,
      withVideo: call.withVideo,
      startedAt: call.startedAt.toISOString(),
      live: isCallLive(call, now),
      length: describeCallLength(call, now),
    })),
    otherIsInCall: live ? (student ? whoIsIn(live, now).mentor : whoIsIn(live, now).student) : false,
    requestNote: mentorship.requestNote ?? null,
    // Kept for app 1.6.0 and older, which opened the website's call page.
    callPath: student ? `/membership/dashboard/mentorship/${id}/call` : `/alumni/mentorship/${id}/call`,
  });
}

/**
 * Everything else about a mentorship from the app: a graduate answering a
 * request, either side ending it, and cancelling or closing a session.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  if (actor.audience === "PATRON") return appError("Mentorship is for students and graduates.", 403, "wrong_portal");
  const { id } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const student = actor.audience === "MEMBER";
  const actorId = student ? actor.member.id : actor.alumni.id;

  try {
    if (body.action === "respond" && !student) {
      const parsed = mentorshipResponseSchema.safeParse({
        decision: body.decision,
        goals: typeof body.goals === "string" ? body.goals : "",
        declineReason: typeof body.declineReason === "string" ? body.declineReason : "",
      });
      if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
      const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
      await respondToMentorshipRequest({
        id,
        alumniId: actorId,
        decision: parsed.data.decision,
        goals: blank(parsed.data.goals),
        declineReason: blank(parsed.data.declineReason),
      });
      return appJson({ message: parsed.data.decision === "ACCEPT" ? "Accepted. Say hello below." : "Declined. The student has been told." });
    }
    if (body.action === "end") {
      await endMentorship({ id, by: student ? "student" : "mentor", actorId });
      return appJson({ message: "The mentorship has ended." });
    }
    if (body.action === "session" && typeof body.sessionId === "string") {
      const status = body.status === "COMPLETED" && !student ? "COMPLETED" : "CANCELLED";
      await setSessionStatus({ sessionId: body.sessionId, status, by: student ? "student" : "mentor", actorId });
      return appJson({ message: status === "COMPLETED" ? "Marked as done." : "Cancelled." });
    }
  } catch (err) {
    if (err instanceof MentorshipError) return appError(err.message, 409, "cannot_change");
    throw err;
  }
  return appError("That change isn't available.", 400);
}
