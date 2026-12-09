import { type NextRequest } from "next/server";
import { PaidDocumentKind } from "@/generated/prisma/client";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import { documentOwners } from "@/lib/api/app-documents";
import { db } from "@/lib/db";
import { createLetter, listLetters } from "@/lib/services/letter-service";
import { formatCedis, priceOf } from "@/lib/services/document-purchase-service";
import { CLOSINGS, EMPTY_LETTER, letterSchema, SALUTATIONS } from "@/lib/validations/letter";
import { formatFullName } from "@/lib/format";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Letters: the person's letters, a blank one filled in with their own
 * details, and saving a new one. Each letter is bought on its own through
 * /pay, and downloaded through /files.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  const owners = documentOwners(actor);
  if (!owners) return appError("Letters are for students and graduates.", 403, "wrong_portal");

  const [letters, paidRows] = await Promise.all([
    listLetters(owners.owner),
    db.documentPurchase.findMany({
      where: {
        ...(owners.owner.kind === "member" ? { memberId: owners.owner.id } : { alumniProfileId: owners.owner.id }),
        kind: PaidDocumentKind.LETTER,
        status: "SUCCESS",
        letterId: { not: null },
      },
      select: { letterId: true },
    }),
  ]);
  const paid = new Set(paidRows.map((row) => row.letterId));

  const blank =
    actor.audience === "MEMBER"
      ? { ...EMPTY_LETTER, senderName: formatFullName(actor.member.firstName, actor.member.middleName, actor.member.lastName), senderPhone: actor.member.phone ?? "", senderEmail: actor.member.email }
      : actor.audience === "ALUMNI"
        ? { ...EMPTY_LETTER, senderName: actor.alumni.fullName, senderPhone: actor.alumni.phone ?? "", senderEmail: actor.alumni.email }
        : EMPTY_LETTER;

  return appJson({
    price: formatCedis(priceOf(PaidDocumentKind.LETTER).pesewas),
    salutations: [...SALUTATIONS],
    closings: [...CLOSINGS],
    blank,
    letters: letters.map((l) => ({
      id: l.id,
      title: l.title,
      subject: l.subject,
      recipientName: l.recipientName,
      updatedAt: l.updatedAt.toISOString(),
      paid: paid.has(l.id),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const owners = documentOwners(auth.actor);
  if (!owners) return appError("Letters are for students and graduates.", 403, "wrong_portal");

  const limit = await checkRateLimit(`app-letter-new:${owners.owner.id}`, { max: 30, windowSeconds: 3600 });
  if (!limit.allowed) return appError("You've started a lot of letters in a short time. Please wait a while.", 429, "rate_limited");

  const parsed = letterSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors, parsed.error.issues[0]?.message);
  const created = await createLetter(owners.owner, parsed.data);
  return appJson({ id: created.id, message: "Saved." });
}
