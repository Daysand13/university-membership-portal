import { type NextRequest } from "next/server";
import { appJson, requireAppActor } from "@/lib/api/app-request";
import { db } from "@/lib/db";
import { DONATION_FUNDS, MAX_DONATION_CEDIS, MIN_DONATION_CEDIS, donationFundLabel } from "@/lib/patron-portal-options";
import { getDonateContent } from "@/lib/services/content-service";
import { getGivingImpact, getGivingSummary, listGivingForAlumni } from "@/lib/services/alumni-giving-service";
import { listDonationsForPatron } from "@/lib/services/patron-finance-service";
import { isPaystackConfigured } from "@/lib/services/paystack-client";
import { formatCedis } from "@/lib/services/document-purchase-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Giving, for everyone signed in: the funds, giving online through /pay,
 * the bank and Mobile Money details for giving another way, and - for a
 * graduate or a patron - their own gifts so far.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;

  const [content, impact] = await Promise.all([getDonateContent(), getGivingImpact()]);

  type Gift = { id: string; amountPesewas: number; fund: string; status: string; paidAt: Date | null; createdAt: Date };
  let gifts: Gift[] = [];
  let lifetimePesewas: number | null = null;
  if (actor.audience === "ALUMNI") {
    const [list, summary] = await Promise.all([listGivingForAlumni(actor.alumni.id), getGivingSummary(actor.alumni.id)]);
    gifts = list;
    lifetimePesewas = summary.lifetimePesewas;
  } else if (actor.audience === "PATRON") {
    gifts = (await listDonationsForPatron(actor.patron.id)).filter((g) => g.status !== "PENDING");
    const total = await db.donation.aggregate({ where: { patronId: actor.patron.id, status: "SUCCESS" }, _sum: { amountPesewas: true } });
    lifetimePesewas = total._sum.amountPesewas ?? 0;
  }

  return appJson({
    onlineEnabled: isPaystackConfigured(),
    minCedis: MIN_DONATION_CEDIS,
    maxCedis: MAX_DONATION_CEDIS,
    canGiveAnonymously: actor.audience !== "MEMBER",
    funds: DONATION_FUNDS.map((f) => ({ value: f.value, label: f.label, description: f.description })),
    intro: content.description || null,
    instructions: content.instructions || null,
    bankDetails: content.bankDetails || null,
    mobileMoneyDetails: content.mobileMoneyDetails || null,
    contactInfo: content.contactInfo || null,
    impact: {
      studentsSupported: impact.studentsSupported,
      assistiveDevicesFunded: impact.assistiveDevicesFunded,
      welfarePaid: formatCedis(impact.welfarePaidPesewas),
    },
    lifetime: lifetimePesewas === null ? null : formatCedis(lifetimePesewas),
    gifts: gifts.map((g) => ({
      id: g.id,
      amount: formatCedis(g.amountPesewas),
      fund: donationFundLabel(g.fund),
      received: g.status === "SUCCESS",
      date: (g.paidAt ?? g.createdAt).toISOString(),
    })),
  });
}
