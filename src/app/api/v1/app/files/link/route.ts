import { type NextRequest } from "next/server";
import { appError, appJson, requireAppActor } from "@/lib/api/app-request";
import { createSessionToken } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { PaidDocumentKind } from "@/generated/prisma/client";
import { documentOwners } from "@/lib/api/app-documents";
import { getDocumentForPatron, getPublishedDocument, incrementDownloadCount } from "@/lib/services/document-service";
import { hasPaidFor } from "@/lib/services/document-purchase-service";
import { getLetter } from "@/lib/services/letter-service";
import { getPresignedDownloadUrl } from "@/lib/storage/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A two-minute link to one of the person's own files - a dues receipt,
 * their CV, a letter, a patron's document - which the app downloads and
 * opens in the phone's PDF viewer. The link names the file and the person;
 * it is checked again when it is used.
 */

const KINDS = ["dues-receipt", "cv", "letter", "patron-document", "library-document"] as const;
type Kind = (typeof KINDS)[number];

export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;

  const body = (await request.json().catch(() => null)) as { kind?: unknown; id?: unknown } | null;
  const kind = KINDS.includes(body?.kind as Kind) ? (body?.kind as Kind) : null;
  const id = typeof body?.id === "string" ? body.id.slice(0, 64) : "";
  if (!kind) return appError("Which file?", 400);

  if (kind === "library-document") {
    const document = await getPublishedDocument(id);
    if (!document) return appError("That document is no longer available.", 404, "not_found");
    await incrementDownloadCount(id);
    const url = document.isPublic && document.publicUrl ? document.publicUrl : await getPresignedDownloadUrl(document.r2ObjectKey, 300);
    return appJson({ url, filename: null, mimeType: document.mimeType });
  }

  if (kind === "patron-document") {
    if (actor.audience !== "PATRON") return appError("That file isn't yours.", 403, "forbidden");
    const document = await getDocumentForPatron(id);
    if (!document) return appError("That document is no longer available.", 404, "not_found");
    await incrementDownloadCount(id);
    const url =
      document.audience === "PUBLIC" && document.isPublic && document.publicUrl
        ? document.publicUrl
        : await getPresignedDownloadUrl(document.r2ObjectKey, 300);
    return appJson({ url, filename: null, mimeType: document.mimeType });
  }

  if (kind === "dues-receipt") {
    if (actor.audience !== "MEMBER") return appError("That file isn't yours.", 403, "forbidden");
    const payment = await db.duesPayment.findUnique({ where: { id }, select: { memberId: true, status: true } });
    if (!payment || payment.memberId !== actor.member.id) return appError("That receipt isn't yours.", 404, "not_found");
    if (payment.status !== "SUCCESS") return appError("There's no receipt for this payment: it hasn't been paid.", 409, "unpaid");
  }
  // Checked here as well as when the link is used, so the app can say why
  // rather than download an error.
  if (kind === "cv" || kind === "letter") {
    const owners = documentOwners(actor);
    if (!owners) return appError("That file isn't yours.", 403, "forbidden");
    if (kind === "cv" && !(await hasPaidFor(owners.purchase, PaidDocumentKind.CV))) {
      return appError("Your CV hasn't been paid for yet.", 402, "unpaid");
    }
    if (kind === "letter") {
      const letter = await getLetter(owners.owner, id);
      if (!letter) return appError("That letter couldn't be found.", 404, "not_found");
      if (!(await hasPaidFor(owners.purchase, PaidDocumentKind.LETTER, { letterId: letter.id }))) {
        return appError("This letter hasn't been paid for yet.", 402, "unpaid");
      }
    }
  }

  const owner = actor.audience === "MEMBER" ? actor.member.id : actor.audience === "ALUMNI" ? actor.alumni.id : actor.patron.id;
  const token = await createSessionToken({ t: "app-file", k: kind, i: id, a: actor.audience, o: owner }, 120);
  const origin = (process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin).replace(/\/+$/, "");
  return appJson({ url: `${origin}/api/v1/app/files/${token}`, filename: null, mimeType: "application/pdf" });
}
