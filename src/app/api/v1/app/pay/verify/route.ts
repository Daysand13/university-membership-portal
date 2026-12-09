import { type NextRequest } from "next/server";
import { appError, appJson, requireAppActor } from "@/lib/api/app-request";
import { confirmPayment } from "@/lib/services/app-payment-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Confirms a payment the app has just watched finish. Idempotent with the webhook. */
export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;

  const body = (await request.json().catch(() => null)) as { reference?: unknown } | null;
  const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
  if (!reference) return appError("Which payment?", 400);

  return appJson(await confirmPayment(reference));
}
