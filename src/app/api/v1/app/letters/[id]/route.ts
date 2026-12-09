import { type NextRequest } from "next/server";
import { PaidDocumentKind } from "@/generated/prisma/client";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import { documentOwners } from "@/lib/api/app-documents";
import { deleteLetter, getLetter, letterToInput, updateLetter } from "@/lib/services/letter-service";
import { formatCedis, hasPaidFor, priceOf } from "@/lib/services/document-purchase-service";
import { letterSchema } from "@/lib/validations/letter";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One letter: reading it, saving changes, or deleting it (a paid-for letter stays). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const owners = documentOwners(auth.actor);
  if (!owners) return appError("Letters are for students and graduates.", 403, "wrong_portal");
  const { id } = await params;

  const letter = await getLetter(owners.owner, id);
  if (!letter) return appError("That letter couldn't be found.", 404, "not_found");
  const paid = await hasPaidFor(owners.purchase, PaidDocumentKind.LETTER, { letterId: letter.id });
  return appJson({ id: letter.id, letter: letterToInput(letter), paid, price: formatCedis(priceOf(PaidDocumentKind.LETTER).pesewas) });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const owners = documentOwners(auth.actor);
  if (!owners) return appError("Letters are for students and graduates.", 403, "wrong_portal");
  const { id } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  if (body.action === "delete") {
    const result = await deleteLetter(owners.owner, id);
    if (!result.ok) return appError(result.error ?? "That letter couldn't be deleted.", 409, "cannot_delete");
    return appJson({ message: "Deleted." });
  }

  const limit = await checkRateLimit(`app-letter:${owners.owner.id}`, { max: 120, windowSeconds: 3600 });
  if (!limit.allowed) return appError("You've saved a lot in a short time. Please wait a while.", 429, "rate_limited");

  const parsed = letterSchema.safeParse(body.letter ?? null);
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors, parsed.error.issues[0]?.message);
  const updated = await updateLetter(owners.owner, id, parsed.data);
  if (!updated) return appError("That letter is not yours, or no longer exists.", 404, "not_found");
  return appJson({ message: "Saved. The letter is up to date." });
}
