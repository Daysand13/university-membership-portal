import { type NextRequest } from "next/server";
import { appJson, requireAppAudience } from "@/lib/api/app-request";
import { countStudyGroupsForMember } from "@/lib/services/study-group-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TRACK_LABEL: Record<string, string> = { UNDERGRADUATE: "Undergraduate", POSTGRADUATE: "Postgraduate" };
const MEMBERSHIP_TYPE_LABEL: Record<string, string> = { REGULAR: "Regular", DISTANCE: "Distance", SANDWICH: "Sandwich" };

/** A student's academic details as the association holds them, their support needs, and what's on file. */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "MEMBER");
  if ("response" in auth) return auth.response;
  const m = auth.actor.member;
  const groupCount = await countStudyGroupsForMember(m.id);
  const row = (label: string, value: string | number | null | undefined) => ({ label, value: value == null || value === "" ? null : String(value) });

  return appJson({
    academic: [
      row("Programme", m.programme),
      row("Academic department", m.academicDepartment),
      row("Study level", m.applicationTrack ? TRACK_LABEL[m.applicationTrack] : null),
      row("Degree category", m.degreeCategory),
      row("Level", m.level),
      row("Campus", m.campus),
      row("Hall of affiliation", m.hallOfAffiliation),
      row("Membership type", m.membershipType ? MEMBERSHIP_TYPE_LABEL[m.membershipType] : null),
      row("Year of admission", m.yearOfAdmission),
      row("Expected graduation", m.expectedGraduationYear),
    ].filter((r) => r.value !== null),
    specialNeedsCategory: m.department,
    specificSupportNeeds: m.specificSupportNeeds,
    documents: {
      passportPhoto: Boolean(m.profileImageUrl),
      medicalReport: Boolean(m.medicalReportUrl),
    },
    studyGroupCount: groupCount,
  });
}
