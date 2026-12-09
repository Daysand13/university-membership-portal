import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { getAlumniStudyRecords } from "@/lib/services/alumni-service";
import { addPriorProgramme, getPriorProgrammeState, PriorProgrammeError, removePriorProgramme } from "@/lib/services/alumni-prior-programme-service";
import { priorProgrammeSchema } from "@/lib/validations/outreach";
import { PRIOR_QUALIFICATIONS } from "@/lib/outreach-options";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RECORD_STATUS: Record<string, string> = { ACTIVE: "In progress", GRADUATED: "Completed", SUSPENDED: "Suspended", INACTIVE: "Inactive" };
const APPLICATION_STATUS: Record<string, string> = {
  PENDING: "Submitted, awaiting review",
  UNDER_REVIEW: "Under review",
  APPROVED: "Approved",
  REJECTED: "Not approved",
  SUSPENDED: "On hold",
};
const TRACK_LABEL: Record<string, string> = { UNDERGRADUATE: "Undergraduate", POSTGRADUATE: "Postgraduate" };

/** A graduate's academic records: graduation, every period of study on record, earlier programmes, further-studies applications. */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "ALUMNI");
  if ("response" in auth) return auth.response;
  const { alumni } = auth.actor;
  const [{ records, furtherStudiesApplications }, prior] = await Promise.all([getAlumniStudyRecords(alumni), getPriorProgrammeState(alumni)]);

  return appJson({
    graduation: { programme: alumni.programme, graduationYear: alumni.graduationYear },
    records: records.map((r) => ({
      id: r.id,
      programme: r.programme,
      status: RECORD_STATUS[r.status] ?? RECORD_STATUS.INACTIVE,
      track: r.track ? (TRACK_LABEL[r.track] ?? r.track) : null,
      level: r.level,
      campus: r.campus,
      academicDepartment: r.academicDepartment,
      indexNumber: r.indexNumber,
      yearOfAdmission: r.yearOfAdmission,
      graduatedAt: r.graduatedAt ? new Date(r.graduatedAt).toISOString() : null,
    })),
    priorProgrammes: prior.eligible
      ? {
          qualifications: [...PRIOR_QUALIFICATIONS],
          setsGraduation: prior.setsGraduation,
          items: prior.programmes.map((p) => ({
            id: p.id,
            qualification: p.qualification,
            programme: p.programme,
            institution: p.institution,
            yearCompleted: p.yearCompleted,
          })),
        }
      : null,
    applications: furtherStudiesApplications.map((a) => ({
      id: a.id,
      status: APPLICATION_STATUS[a.status] ?? a.status,
      programme: a.programme,
      level: a.level,
      indexNumber: a.indexNumber,
      submittedAt: a.submittedAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "ALUMNI");
  if ("response" in auth) return auth.response;
  const { alumni } = auth.actor;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  const limit = await checkRateLimit(`app-prior-programme:${alumni.id}`, { max: 30, windowSeconds: 3600 });
  if (!limit.allowed) return appError("Please wait a while and try again.", 429, "rate_limited");

  if (body.action === "remove" && typeof body.id === "string") {
    await removePriorProgramme({ alumniId: alumni.id, id: body.id });
    return appJson({ message: "Removed." });
  }
  if (body.action === "add") {
    const parsed = priorProgrammeSchema.safeParse({
      qualification: body.qualification,
      programme: body.programme,
      institution: body.institution,
      yearCompleted: typeof body.yearCompleted === "string" ? body.yearCompleted : "",
    });
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    try {
      await addPriorProgramme({
        alumni,
        qualification: parsed.data.qualification,
        programme: parsed.data.programme,
        institution: parsed.data.institution,
        yearCompleted: parsed.data.yearCompleted ? Number(parsed.data.yearCompleted) : null,
      });
    } catch (err) {
      if (err instanceof PriorProgrammeError) return appError(err.message, 409, "cannot_add");
      throw err;
    }
    return appJson({ message: "Added." });
  }
  return appError("What should change?", 400);
}
