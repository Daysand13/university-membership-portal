import { type NextRequest } from "next/server";
import { appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { db } from "@/lib/db";
import { mentorSettingsSchema } from "@/lib/validations/alumni-portal";
import { getMentorMetrics } from "@/lib/services/mentorship-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A graduate's mentoring: whether they're offering, when they're free, how many students, and how it's going. */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "ALUMNI");
  if ("response" in auth) return auth.response;
  const { alumni } = auth.actor;
  const metrics = await getMentorMetrics(alumni.id);
  return appJson({
    settings: {
      willingToMentor: alumni.willingToMentor,
      mentorAvailability: alumni.mentorAvailability ?? "",
      mentorCapacity: alumni.mentorCapacity,
    },
    metrics: {
      activeMentees: metrics.activeMentees,
      totalMentees: metrics.totalMentees,
      pendingRequests: metrics.pendingRequests,
      sessionsCompleted: metrics.sessionsCompleted,
    },
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "ALUMNI");
  if ("response" in auth) return auth.response;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const parsed = mentorSettingsSchema.safeParse({
    willingToMentor: body.willingToMentor === true,
    mentorAvailability: typeof body.mentorAvailability === "string" ? body.mentorAvailability : "",
    mentorCapacity: body.mentorCapacity ?? "3",
  });
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);

  await db.alumniProfile.update({
    where: { id: auth.actor.alumni.id },
    data: {
      willingToMentor: parsed.data.willingToMentor,
      mentorAvailability: parsed.data.mentorAvailability?.trim() ? parsed.data.mentorAvailability.trim() : null,
      mentorCapacity: parsed.data.mentorCapacity,
    },
  });
  return appJson({ message: parsed.data.willingToMentor ? "Saved. Students can ask you to mentor them." : "Saved. You're not taking new students." });
}
