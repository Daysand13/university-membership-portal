import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { checkRateLimit, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { academicChoiceErrors, alumniFurtherStudiesSchema, specialNeedsCategoryErrors } from "@/lib/validations/membership";
import { getAcademicOptions } from "@/lib/services/academic-options-service";
import { getSpecialNeedsCategories } from "@/lib/services/special-needs-category-service";
import { adoptEnrollmentUpload, EnrollmentUploadError } from "@/lib/services/enrollment-upload-service";
import { DuplicateEmailError, DuplicateIndexNumberError, submitFurtherStudiesApplication } from "@/lib/services/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A graduate coming back to study: the same application as the website's
 * Further Studies page. The choices (campus, programme and so on) come
 * from /join/options, the same lists the student application uses, and
 * attachments go up through /join/upload.
 */

function nameParts(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0] ?? "", middleName: "", lastName: "" };
  return { firstName: parts[0] ?? "", middleName: parts.slice(1, -1).join(" "), lastName: parts[parts.length - 1] ?? "" };
}

export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "ALUMNI");
  if ("response" in auth) return auth.response;
  const { alumni } = auth.actor;
  return appJson({
    attachmentsRequired: !alumni.sourceMemberId,
    prefill: { ...nameParts(alumni.fullName), email: alumni.email, phone: alumni.phone ?? "" },
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "ALUMNI");
  if ("response" in auth) return auth.response;
  const { alumni } = auth.actor;

  const limit = await checkRateLimit(`further-studies-submit:alumni:${alumni.id}`, { max: 5, windowSeconds: 3600 });
  if (!limit.allowed) return appError(RATE_LIMIT_MESSAGE, 429, "rate_limited");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) return appError("That application wasn't readable. Please try again.", 400);

  const { profilePictureToken, medicalReportToken, ...fields } = body;
  const passportToken = typeof profilePictureToken === "string" ? profilePictureToken : "";
  const medicalToken = typeof medicalReportToken === "string" ? medicalReportToken : "";
  const attachmentsRequired = !alumni.sourceMemberId;

  const parsed = alumniFurtherStudiesSchema.safeParse({
    ...fields,
    agreedToTerms: fields.agreedToTerms === true || fields.agreedToTerms === "true",
    specificSupportNeeds: Array.isArray(fields.specificSupportNeeds) ? fields.specificSupportNeeds : [],
  });
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);

  const [academicOptions, categories] = await Promise.all([getAcademicOptions(), getSpecialNeedsCategories()]);
  const choiceErrors = {
    ...academicChoiceErrors(academicOptions, parsed.data.track, parsed.data),
    ...specialNeedsCategoryErrors(categories, parsed.data.department),
  };
  if (Object.keys(choiceErrors).length > 0) return appFieldErrors(choiceErrors);

  if (attachmentsRequired && !passportToken) return appFieldErrors({ profilePicture: ["Please attach a passport picture."] });
  if (attachmentsRequired && !medicalToken) return appFieldErrors({ medicalReportKey: ["Please attach your medical report / disability assessment."] });

  let profileImageUrl: string | null = null;
  let medicalReportUrl: string | null = null;
  try {
    profileImageUrl = await adoptEnrollmentUpload("passport", passportToken);
  } catch (err) {
    if (err instanceof EnrollmentUploadError) return appFieldErrors({ profilePicture: [err.message] });
    throw err;
  }
  try {
    medicalReportUrl = await adoptEnrollmentUpload("medical", medicalToken);
  } catch (err) {
    if (err instanceof EnrollmentUploadError) return appFieldErrors({ medicalReportKey: [err.message] });
    throw err;
  }

  try {
    await submitFurtherStudiesApplication(alumni, parsed.data, profileImageUrl, medicalReportUrl);
  } catch (err) {
    if (err instanceof DuplicateIndexNumberError) return appFieldErrors({ indexNumber: [err.message] });
    if (err instanceof DuplicateEmailError) return appError(err.message, 409, "duplicate");
    throw err;
  }
  return appJson({ message: "Submitted. The association will review it and email you." });
}
