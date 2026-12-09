import { renderToBuffer } from "@react-pdf/renderer";
import { PaidDocumentKind } from "@/generated/prisma/client";
import { verifySessionToken } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { renderDuesReceipt } from "@/lib/services/dues-receipt-service";
import { loadCvDocument } from "@/lib/services/cv-service";
import { hasPaidFor } from "@/lib/services/document-purchase-service";
import { getEmailBrand } from "@/lib/services/content-service";
import { getLetter, letterToInput } from "@/lib/services/letter-service";
import { cvHasSubstance } from "@/lib/validations/cv";
import { MemberCvPdf } from "@/lib/pdf/MemberCvPdf";
import { LetterPdf, letterFilename } from "@/lib/pdf/LetterPdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Hands over a file the app asked for a link to a moment ago (files/link).
 * The same PDFs, and the same "have you paid for it" checks, as the
 * website's own download routes.
 */

type Claims = { t?: string; k?: string; i?: string; a?: string; o?: string };

const plain = (message: string, status: number) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

const pdf = (content: Uint8Array, filename: string) =>
  new Response(new Uint8Array(content), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const claims = await verifySessionToken<Claims>(token);
  if (!claims || claims.t !== "app-file" || !claims.k || !claims.o || !claims.a) return plain("That link has expired. Please try again from the app.", 410);

  const ownerKind = claims.a === "MEMBER" ? "member" : claims.a === "ALUMNI" ? "alumni" : null;

  if (claims.k === "dues-receipt") {
    const payment = await db.duesPayment.findUnique({ where: { id: claims.i ?? "" }, select: { memberId: true } });
    if (claims.a !== "MEMBER" || !payment || payment.memberId !== claims.o) return plain("Receipt not found.", 404);
    const receipt = await renderDuesReceipt(claims.i ?? "");
    if (!receipt) return plain("There's no receipt for this payment: it hasn't been paid.", 404);
    return pdf(new Uint8Array(receipt.content), receipt.filename);
  }

  if (!ownerKind) return plain("That file isn't yours.", 403);
  const person =
    ownerKind === "member"
      ? await db.member.findUnique({ where: { id: claims.o }, select: { email: true } })
      : await db.alumniProfile.findUnique({ where: { id: claims.o }, select: { email: true } });
  if (!person) return plain("We couldn't find your record.", 404);
  const owner = { kind: ownerKind, id: claims.o, email: person.email } as const;

  if (claims.k === "cv") {
    if (!(await hasPaidFor(owner, PaidDocumentKind.CV))) return plain("This CV hasn't been paid for yet.", 402);
    const [document, brand] = await Promise.all([loadCvDocument({ kind: ownerKind, id: claims.o }), getEmailBrand()]);
    if (!document) return plain("We couldn't find your record.", 404);
    if (!cvHasSubstance(document.cv)) return plain("Fill in your CV before downloading it.", 409);
    const buffer = await renderToBuffer(<MemberCvPdf document={document} associationName={brand.siteTitle} />);
    return pdf(new Uint8Array(buffer), `${document.fullName.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-cv.pdf`);
  }

  if (claims.k === "letter") {
    const letter = await getLetter({ kind: ownerKind, id: claims.o }, claims.i ?? "");
    if (!letter) return plain("We couldn't find that letter.", 404);
    if (!(await hasPaidFor(owner, PaidDocumentKind.LETTER, { letterId: letter.id }))) return plain("This letter hasn't been paid for yet.", 402);
    const input = letterToInput(letter);
    const buffer = await renderToBuffer(<LetterPdf letter={input} />);
    return pdf(new Uint8Array(buffer), letterFilename(input));
  }

  return plain("Unknown file.", 404);
}
