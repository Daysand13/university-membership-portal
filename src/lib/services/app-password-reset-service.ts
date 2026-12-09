import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { sendEmail } from "@/lib/email/client";
import { appPasswordResetCodeEmail } from "@/lib/email/templates";
import { getEmailBrand } from "@/lib/services/content-service";
import { firstNameOf, notifyPasswordChanged, patronSalutation } from "@/lib/services/account-notification-service";

/**
 * Forgotten passwords, in the app.
 *
 * The website emails a link that opens the website. The app emails a
 * six-digit code instead, which the person types into the app with their
 * new password, so getting back in never leaves the app.
 *
 * One code covers every account on the address: a student record, an
 * alumni profile and a patron account can share an email, and the person
 * asking has forgotten "their password", not one portal's. Only the newest
 * code for an address works, for 30 minutes, for at most five tries, and
 * once used it is gone. The code is stored only as an HMAC.
 */

export const RESET_CODE_MINUTES = 30;
export const RESET_CODE_TRIES = 5;

export class ResetCodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResetCodeError";
  }
}

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set");
  return value;
}

function codeHash(email: string, code: string): string {
  return createHmac("sha256", secret()).update(`app-password-reset:${email}:${code}`).digest("hex");
}

/** Every account the address can get back into. */
async function accountsFor(email: string) {
  const [member, alumni, patron] = await Promise.all([
    db.member.findUnique({ where: { email }, select: { id: true, email: true, firstName: true } }),
    db.alumniProfile.findUnique({
      where: { email },
      select: { id: true, email: true, fullName: true, passwordHash: true, mustSetPassword: true },
    }),
    db.patronProfile.findUnique({ where: { email }, select: { id: true, email: true, title: true, fullName: true, status: true } }),
  ]);
  return { member, alumni, patron: patron && patron.status !== "REJECTED" ? patron : null };
}

function portalNames(accounts: Awaited<ReturnType<typeof accountsFor>>): string[] {
  return [
    accounts.member ? "Student Portal account" : null,
    accounts.alumni ? "Alumni Portal account" : null,
    accounts.patron ? "Patrons' Portal account" : null,
  ].filter((name): name is string => name !== null);
}

/**
 * Emails a code, if the address has an account. Says nothing different
 * when it hasn't, so the form can't be used to find out who is a member.
 */
export async function requestAppPasswordReset(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const accounts = await accountsFor(email);
  const portals = portalNames(accounts);
  if (portals.length === 0) return;

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  await db.$transaction([
    // A new code replaces any earlier one.
    db.appPasswordResetCode.updateMany({ where: { email, usedAt: null }, data: { usedAt: now } }),
    db.appPasswordResetCode.create({
      data: { email, codeHash: codeHash(email, code), expiresAt: new Date(now.getTime() + RESET_CODE_MINUTES * 60_000) },
    }),
  ]);

  const firstName = accounts.member?.firstName ?? (accounts.alumni ? firstNameOf(accounts.alumni.fullName) : null) ?? (accounts.patron ? patronSalutation(accounts.patron) : "there");
  const { subject, html } = appPasswordResetCodeEmail({ firstName, code, portals, minutes: RESET_CODE_MINUTES, brand: await getEmailBrand() });
  const [entityType, entityId] = accounts.member
    ? ["Member", accounts.member.id]
    : accounts.alumni
      ? ["AlumniProfile", accounts.alumni.id]
      : ["PatronProfile", accounts.patron!.id];
  await sendEmail({ to: email, subject, html, template: "app-password-reset-code", entityType, entityId });
}

/**
 * Checks the code and, if it's right, sets the new password on every
 * account on the address. Throws ResetCodeError with something to show.
 * Returns which portals changed.
 */
export async function resetPasswordWithAppCode(params: { email: string; code: string; newPassword: string }): Promise<string[]> {
  const email = params.email.trim().toLowerCase();
  const code = params.code.replace(/\D/g, "");

  const row = await db.appPasswordResetCode.findFirst({
    where: { email, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  const expired = "That code has expired, or a newer one has been sent. Ask for a new code.";
  if (!row) throw new ResetCodeError(expired);

  // Counted before it's checked, so two phones guessing at once can't get
  // more than five tries between them.
  const counted = await db.appPasswordResetCode.updateMany({
    where: { id: row.id, usedAt: null, attempts: { lt: RESET_CODE_TRIES } },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count === 0) throw new ResetCodeError("That code has had too many wrong tries. Ask for a new code.");

  const given = Buffer.from(codeHash(email, code), "hex");
  const expected = Buffer.from(row.codeHash, "hex");
  if (code.length !== 6 || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    const left = RESET_CODE_TRIES - (row.attempts + 1);
    throw new ResetCodeError(
      left > 0
        ? `That code isn't right. Check the email and try again (${left} ${left === 1 ? "try" : "tries"} left).`
        : "That code isn't right, and it can't be tried again. Ask for a new code.",
    );
  }

  // Used once: whichever request gets here first is the only one that resets.
  const claimed = await db.appPasswordResetCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count === 0) throw new ResetCodeError(expired);

  const accounts = await accountsFor(email);
  const portals = portalNames(accounts);
  if (portals.length === 0) throw new ResetCodeError("There's no longer an account on that address.");

  const passwordHash = await hashPassword(params.newPassword);
  const now = new Date();
  await db.$transaction([
    ...(accounts.member
      ? [
          db.member.update({ where: { id: accounts.member.id }, data: { passwordHash, mustChangePassword: false } }),
          db.passwordResetToken.updateMany({ where: { memberId: accounts.member.id, usedAt: null }, data: { usedAt: now } }),
        ]
      : []),
    ...(accounts.alumni
      ? [
          db.alumniProfile.update({ where: { id: accounts.alumni.id }, data: { passwordHash, mustSetPassword: false } }),
          db.alumniPasswordResetToken.updateMany({ where: { alumniId: accounts.alumni.id, usedAt: null }, data: { usedAt: now } }),
        ]
      : []),
    // A patron's emailed links are tied to the old password, so changing it ends them.
    ...(accounts.patron ? [db.patronProfile.update({ where: { id: accounts.patron.id }, data: { passwordHash } })] : []),
  ]);

  const notices: Promise<void>[] = [];
  if (accounts.member) {
    notices.push(notifyPasswordChanged({ portal: "Member", email, firstName: accounts.member.firstName, entityType: "Member", entityId: accounts.member.id }));
  }
  // An invited graduate setting their first password isn't a change worth an alert.
  if (accounts.alumni && accounts.alumni.passwordHash && !accounts.alumni.mustSetPassword) {
    notices.push(
      notifyPasswordChanged({ portal: "Alumni", email, firstName: firstNameOf(accounts.alumni.fullName), entityType: "AlumniProfile", entityId: accounts.alumni.id }),
    );
  }
  if (accounts.patron) {
    notices.push(notifyPasswordChanged({ portal: "Patron", email, firstName: patronSalutation(accounts.patron), entityType: "PatronProfile", entityId: accounts.patron.id }));
  }
  for (const result of await Promise.allSettled(notices)) {
    if (result.status === "rejected") console.error("[app-password-reset] notice", result.reason);
  }
  return portals;
}
