import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { mentorshipRequestSchema } from "@/lib/validations/student-portal";
import { listAvailableMentors, listMentorshipsForStudent, MentorshipError, requestMentorship } from "@/lib/services/mentorship-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Finding a mentor: the graduates offering, with their photos and what
 * they do, and asking one of them. The website's own rules: one active
 * mentor at a time, and a graduate who is full is shown as full.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "MEMBER");
  if ("response" in auth) return auth.response;
  const memberId = auth.actor.member.id;

  const [mentors, mentorships] = await Promise.all([listAvailableMentors(memberId), listMentorshipsForStudent(memberId)]);
  const canAskAnother = !mentorships.some((m) => m.status === "ACTIVE");

  return appJson({
    canAskAnother,
    mentors: mentors.map((m) => ({
      id: m.id,
      name: m.fullName,
      photoUrl: m.profileImageUrl,
      role: [m.currentPosition, m.currentOrganization].filter(Boolean).join(" at ") || m.profession || m.programme,
      programme: m.programme,
      graduationYear: m.graduationYear,
      bio: m.bio,
      availability: m.availability,
      activeMentees: m.activeMentees,
      capacity: m.capacity,
      hasRoom: m.hasRoom,
      myStatus: m.myStatus,
      canAsk: canAskAnother && m.hasRoom && m.myStatus !== "REQUESTED" && m.myStatus !== "ACTIVE",
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "MEMBER");
  if ("response" in auth) return auth.response;
  const { member } = auth.actor;

  const parsed = mentorshipRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);

  const limit = await checkRateLimit(`mentor-request:${member.id}`, { max: 10, windowSeconds: 24 * 3600 });
  if (!limit.allowed) return appError("You've done this a lot in a short time. Please wait a while and try again.", 429, "rate_limited");

  try {
    await requestMentorship({ member, alumniId: parsed.data.alumniId, requestNote: parsed.data.requestNote });
  } catch (err) {
    if (err instanceof MentorshipError) return appError(err.message, 409, "cannot_request");
    throw err;
  }
  return appJson({ message: "Sent. You'll hear by email, and here, when they answer." });
}
