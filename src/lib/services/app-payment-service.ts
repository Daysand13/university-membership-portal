import "server-only";
import { PaidDocumentKind } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { AppActor } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCurrentAcademicYear, hasPaidDuesForYear, initiateDuesPayment, verifyAndRecordDuesPayment } from "@/lib/services/dues-service";
import {
  isDocumentPurchaseReference,
  startDocumentPurchase,
  verifyAndRecordPurchase,
  type PurchaseOwner,
} from "@/lib/services/document-purchase-service";
import { initiatePatronDonation, isDonationReference, verifyAndRecordDonation } from "@/lib/services/patron-finance-service";
import { initiateAlumniDonation } from "@/lib/services/alumni-giving-service";
import { initiatePublicDonation } from "@/lib/services/public-giving-service";
import { cedisToPesewas, donationSchema } from "@/lib/validations/patron-portal";
import { formatFullName } from "@/lib/format";

/**
 * Paying for things from the app: dues, a CV, a letter, a nomination form,
 * a gift. The same services and the same Paystack account as the website;
 * only the address Paystack sends the person back to differs, so the app
 * can see the checkout finish and confirm it without ever opening the
 * website. The webhook records every payment either way.
 */

export type PayRequest =
  | { for: "dues" }
  | { for: "cv" }
  | { for: "letter"; letterId: string }
  | { for: "nomination-form"; positionId: string }
  | { for: "gift"; amount: string; fund: string; anonymous?: boolean };

export type PayStart =
  | { ok: true; authorizationUrl: string; returnUrl: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export function appReturnUrl(): string {
  return `${(process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "")}/api/v1/app/pay/return`;
}

function purchaseOwner(actor: AppActor): PurchaseOwner | null {
  if (actor.audience === "MEMBER") return { kind: "member", id: actor.member.id, email: actor.member.email };
  if (actor.audience === "ALUMNI") return { kind: "alumni", id: actor.alumni.id, email: actor.alumni.email };
  return null;
}

export async function startAppPayment(actor: AppActor, request: PayRequest): Promise<PayStart> {
  const callbackUrl = appReturnUrl();
  const done = (result: { ok: true; authorizationUrl: string } | { ok: false; error: string }): PayStart =>
    result.ok ? { ok: true, authorizationUrl: result.authorizationUrl, returnUrl: callbackUrl } : result;

  const actorId = actor.audience === "MEMBER" ? actor.member.id : actor.audience === "ALUMNI" ? actor.alumni.id : actor.patron.id;
  const limit = await checkRateLimit(`app-pay:${actorId}`, { max: 30, windowSeconds: 3600 });
  if (!limit.allowed) return { ok: false, error: "You've started several payments in a short time. Please wait a while and try again." };

  switch (request.for) {
    case "dues": {
      if (actor.audience !== "MEMBER") return { ok: false, error: "Dues are paid by students." };
      return done(await initiateDuesPayment({ member: actor.member, callbackUrl }));
    }
    case "cv": {
      const owner = purchaseOwner(actor);
      if (!owner) return { ok: false, error: "The CV builder is for students and graduates." };
      return done(await startDocumentPurchase({ owner, kind: PaidDocumentKind.CV, callbackUrl }));
    }
    case "letter": {
      const owner = purchaseOwner(actor);
      if (!owner) return { ok: false, error: "Letters are for students and graduates." };
      const letter = await db.memberLetter.findFirst({
        where: { id: String(request.letterId ?? ""), ...(owner.kind === "member" ? { memberId: owner.id } : { alumniProfileId: owner.id }) },
        select: { id: true },
      });
      if (!letter) return { ok: false, error: "That letter is not yours, or no longer exists." };
      return done(await startDocumentPurchase({ owner, kind: PaidDocumentKind.LETTER, callbackUrl, letterId: letter.id }));
    }
    case "nomination-form": {
      if (actor.audience !== "MEMBER") return { ok: false, error: "Only students can stand for office." };
      const { member } = actor;
      if (!(await hasPaidDuesForYear(member.id, getCurrentAcademicYear()))) {
        return { ok: false, error: "Your dues for this year need to be paid first." };
      }
      const position = await db.electionPosition.findUnique({ where: { id: String(request.positionId ?? "") } });
      if (!position) return { ok: false, error: "That post is no longer on the ballot." };
      return done(
        await startDocumentPurchase({
          owner: { kind: "member", id: member.id, email: member.email },
          kind: PaidDocumentKind.NOMINATION_FORM,
          callbackUrl,
          position: { id: position.id, title: position.title, nominationFeePesewas: position.nominationFeePesewas },
        }),
      );
    }
    case "gift": {
      const parsed = donationSchema.safeParse({
        amount: String(request.amount ?? ""),
        fund: String(request.fund ?? ""),
        anonymous: Boolean(request.anonymous),
      });
      if (!parsed.success) return { ok: false, error: "Some details need correcting.", fieldErrors: parsed.error.flatten().fieldErrors };
      const amountPesewas = cedisToPesewas(parsed.data.amount);
      if (actor.audience === "PATRON") {
        return done(
          await initiatePatronDonation({ patron: actor.patron, amountPesewas, fund: parsed.data.fund, anonymous: parsed.data.anonymous, callbackUrl }),
        );
      }
      if (actor.audience === "ALUMNI") {
        return done(
          await initiateAlumniDonation({ alumni: actor.alumni, amountPesewas, fund: parsed.data.fund, anonymous: parsed.data.anonymous, callbackUrl }),
        );
      }
      // A student giving: recorded as a gift from the public, in their name.
      const { member } = actor;
      return done(
        await initiatePublicDonation({
          donorName: formatFullName(member.firstName, member.middleName, member.lastName),
          donorEmail: member.email,
          amountPesewas,
          fund: parsed.data.fund,
          callbackUrl,
          sourcePage: "ASSN app's Donate",
        }),
      );
    }
    default:
      return { ok: false, error: "That isn't something the app can take payment for." };
  }
}

export type PaymentOutcome = { status: "SUCCESS" | "FAILED" | "UNKNOWN"; message: string; kind: string | null };

/** The same three-way dispatch as the Paystack webhook: the reference says which kind of payment it is. */
export async function confirmPayment(reference: string): Promise<PaymentOutcome> {
  if (!reference || reference.length > 200) return { status: "UNKNOWN", message: "That payment couldn't be found.", kind: null };
  if (isDonationReference(reference)) {
    const result = await verifyAndRecordDonation(reference);
    return outcome(result, "gift", "Thank you. Your gift has been received.");
  }
  if (isDocumentPurchaseReference(reference)) {
    const result = await verifyAndRecordPurchase(reference);
    const kind = result.ok ? (result.kind === "CV" ? "cv" : result.kind === "LETTER" ? "letter" : "nomination-form") : null;
    const message =
      kind === "cv"
        ? "Paid. Your CV is ready to download."
        : kind === "letter"
          ? "Paid. Your letter is ready to download."
          : "Paid. You can now fill in your nomination form.";
    return { ...outcome(result, kind ?? "document", message), kind };
  }
  const result = await verifyAndRecordDuesPayment(reference);
  return outcome(result, "dues", "Paid. Your dues for the year are settled, and your ID card is active.");
}

function outcome(
  result: { ok: true; status: "SUCCESS" | "FAILED" } | { ok: false; error: string },
  kind: string,
  successMessage: string,
): PaymentOutcome {
  if (!result.ok) {
    return {
      status: "UNKNOWN",
      kind,
      message: "We couldn't confirm the payment with Paystack just now. If money left your account it will still be recorded, usually within a few minutes.",
    };
  }
  return result.status === "SUCCESS"
    ? { status: "SUCCESS", kind, message: successMessage }
    : { status: "FAILED", kind, message: "The payment didn't go through, and nothing was taken. You can try again." };
}
