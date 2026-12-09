import { type NextRequest } from "next/server";
import type { AlumniProfile, PatronProfile } from "@/generated/prisma/client";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { changePasswordSchema } from "@/lib/validations/membership";
import { alumniCareerUpdateSchema, alumniChangePasswordSchema, alumniProfileUpdateSchema } from "@/lib/validations/alumni";
import { PATRON_TITLES, patronChangePasswordSchema, patronProfileUpdateSchema } from "@/lib/validations/patron";
import { changeMemberPassword, InvalidCredentialsError } from "@/lib/services/membership-service";
import { changeAlumniPassword, InvalidAlumniCredentialsError, updateAlumniCareer, updateAlumniProfile } from "@/lib/services/alumni-service";
import { changePatronPassword, IncorrectPatronPasswordError, updatePatronProfile } from "@/lib/services/patron-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A person's account in the app: their details (graduates and patrons;
 * students have /profile), a graduate's career, and changing the password.
 * The website's own schemas and services, so a change made here is the
 * same change made there.
 */

const blankToNull = (value: string | undefined | null) => (value && value.trim() ? value.trim() : null);

function alumniView(a: AlumniProfile) {
  return {
    profile: {
      fullName: a.fullName,
      phone: a.phone ?? "",
      profession: a.profession ?? "",
      currentLocation: a.currentLocation ?? "",
      bio: a.bio ?? "",
      willingToMentor: a.willingToMentor,
      directoryVisible: a.directoryVisible,
    },
    career: {
      profession: a.profession ?? "",
      currentPosition: a.currentPosition ?? "",
      currentOrganization: a.currentOrganization ?? "",
      industry: a.industry ?? "",
      currentLocation: a.currentLocation ?? "",
      country: a.country ?? "",
      linkedinUrl: a.linkedinUrl ?? "",
      websiteUrl: a.websiteUrl ?? "",
    },
  };
}

function patronView(p: PatronProfile) {
  return {
    profile: {
      title: p.title ?? "",
      fullName: p.fullName,
      phone: p.phone ?? "",
      occupation: p.occupation ?? "",
      organization: p.organization ?? "",
      jobTitle: p.jobTitle ?? "",
      address: p.address ?? "",
      region: p.region ?? "",
    },
    titles: [...PATRON_TITLES],
  };
}

export async function GET(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  if (actor.audience === "ALUMNI") return appJson({ audience: "ALUMNI", email: actor.alumni.email, ...alumniView(actor.alumni) });
  if (actor.audience === "PATRON") return appJson({ audience: "PATRON", email: actor.patron.email, ...patronView(actor.patron) });
  return appJson({ audience: "MEMBER", email: actor.member.email });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const action = body.action;
  const id = actor.audience === "MEMBER" ? actor.member.id : actor.audience === "ALUMNI" ? actor.alumni.id : actor.patron.id;

  const limit = await checkRateLimit(`app-account:${action}:${id}`, { max: 20, windowSeconds: 3600 });
  if (!limit.allowed) return appError("You've made a lot of changes in a short time. Please wait a while and try again.", 429, "rate_limited");

  if (action === "password") {
    const input = {
      currentPassword: String(body.currentPassword ?? ""),
      newPassword: String(body.newPassword ?? ""),
      confirmNewPassword: String(body.confirmNewPassword ?? ""),
      // The student schema calls the confirmation box confirmPassword.
      confirmPassword: String(body.confirmNewPassword ?? ""),
    };
    try {
      if (actor.audience === "MEMBER") {
        const parsed = changePasswordSchema.safeParse(input);
        if (!parsed.success) return appFieldErrors(renameConfirm(parsed.error.flatten().fieldErrors));
        await changeMemberPassword({ memberId: id, currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword });
      } else if (actor.audience === "ALUMNI") {
        const parsed = alumniChangePasswordSchema.safeParse(input);
        if (!parsed.success) return appFieldErrors(renameConfirm(parsed.error.flatten().fieldErrors));
        await changeAlumniPassword({ alumniId: id, currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword });
      } else {
        const parsed = patronChangePasswordSchema.safeParse(input);
        if (!parsed.success) return appFieldErrors(renameConfirm(parsed.error.flatten().fieldErrors));
        await changePatronPassword(id, parsed.data.currentPassword, parsed.data.newPassword);
      }
    } catch (err) {
      if (err instanceof InvalidCredentialsError || err instanceof InvalidAlumniCredentialsError || err instanceof IncorrectPatronPasswordError) {
        return appFieldErrors({ currentPassword: [err.message] });
      }
      throw err;
    }
    return appJson({ message: "Your password has been changed." });
  }

  if (action === "profile" && actor.audience === "ALUMNI") {
    const parsed = alumniProfileUpdateSchema.safeParse({ ...body, willingToMentor: body.willingToMentor === true, directoryVisible: body.directoryVisible === true });
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    const updated = await updateAlumniProfile(id, {
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      profession: parsed.data.profession || null,
      currentLocation: parsed.data.currentLocation || null,
      bio: parsed.data.bio || null,
      willingToMentor: parsed.data.willingToMentor,
      directoryVisible: parsed.data.directoryVisible,
    });
    return appJson({ message: "Saved.", ...alumniView(updated) });
  }

  // The app's one "My details" form: about the person and their work, saved together.
  if (action === "details" && actor.audience === "ALUMNI") {
    const profile = alumniProfileUpdateSchema.safeParse({
      ...body,
      willingToMentor: actor.alumni.willingToMentor,
      directoryVisible: body.directoryVisible === true,
    });
    const career = alumniCareerUpdateSchema.safeParse(body);
    if (!profile.success || !career.success) {
      return appFieldErrors({
        ...(profile.success ? {} : profile.error.flatten().fieldErrors),
        ...(career.success ? {} : career.error.flatten().fieldErrors),
      });
    }
    await updateAlumniProfile(id, {
      fullName: profile.data.fullName,
      phone: profile.data.phone,
      profession: profile.data.profession || null,
      currentLocation: profile.data.currentLocation || null,
      bio: profile.data.bio || null,
      willingToMentor: actor.alumni.willingToMentor,
      directoryVisible: profile.data.directoryVisible,
    });
    const updated = await updateAlumniCareer(id, {
      profession: blankToNull(career.data.profession),
      currentPosition: blankToNull(career.data.currentPosition),
      currentOrganization: blankToNull(career.data.currentOrganization),
      industry: blankToNull(career.data.industry),
      currentLocation: blankToNull(career.data.currentLocation),
      country: blankToNull(career.data.country),
      linkedinUrl: blankToNull(career.data.linkedinUrl),
      websiteUrl: blankToNull(career.data.websiteUrl),
    });
    return appJson({ message: "Saved.", ...alumniView(updated) });
  }

  if (action === "career" && actor.audience === "ALUMNI") {
    const parsed = alumniCareerUpdateSchema.safeParse(body);
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    const updated = await updateAlumniCareer(id, {
      profession: blankToNull(parsed.data.profession),
      currentPosition: blankToNull(parsed.data.currentPosition),
      currentOrganization: blankToNull(parsed.data.currentOrganization),
      industry: blankToNull(parsed.data.industry),
      currentLocation: blankToNull(parsed.data.currentLocation),
      country: blankToNull(parsed.data.country),
      linkedinUrl: blankToNull(parsed.data.linkedinUrl),
      websiteUrl: blankToNull(parsed.data.websiteUrl),
    });
    return appJson({ message: "Saved. Your career details are up to date.", ...alumniView(updated) });
  }

  if (action === "profile" && actor.audience === "PATRON") {
    const parsed = patronProfileUpdateSchema.safeParse(body);
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    const updated = await updatePatronProfile(id, parsed.data);
    return appJson({ message: "Saved.", ...patronView(updated) });
  }

  return appError("That change isn't available here.", 400);
}

/** One name for the confirmation box, whichever schema checked it. */
function renameConfirm(errors: Record<string, string[] | undefined>) {
  const { confirmPassword, ...rest } = errors;
  return confirmPassword ? { ...rest, confirmNewPassword: confirmPassword } : errors;
}
