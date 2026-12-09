import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import { startAppPayment, type PayRequest } from "@/lib/services/app-payment-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Starts a payment and answers with Paystack's checkout address, which the
 * app opens in its own checkout panel, and the address Paystack will send
 * the person back to once they've paid, which the app watches for.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;

  const body = (await request.json().catch(() => null)) as PayRequest | null;
  if (!body || typeof body !== "object" || typeof body.for !== "string") return appError("Say what the payment is for.", 400);

  const result = await startAppPayment(auth.actor, body);
  if (!result.ok) return result.fieldErrors ? appFieldErrors(result.fieldErrors, result.error) : appError(result.error, 409, "cannot_pay");
  return appJson({ authorizationUrl: result.authorizationUrl, returnUrl: result.returnUrl });
}
