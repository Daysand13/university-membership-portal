import { router } from "expo-router";
import { api } from "../api/client";

/**
 * Paying for something from the app. The server starts the payment with
 * Paystack and answers with the checkout address; the checkout screen
 * shows Paystack's own page inside the app and confirms the payment the
 * moment Paystack hands back. The screen that asked can refresh itself
 * when it is shown again (useRefreshOnReturn).
 */

export type PayFor =
  | { for: "dues" }
  | { for: "cv" }
  | { for: "letter"; letterId: string }
  | { for: "nomination-form"; positionId: string }
  | { for: "gift"; amount: string; fund: string; anonymous?: boolean };

export async function startPayment(request: PayFor, title: string): Promise<void> {
  const reply = await api.post<{ authorizationUrl: string; returnUrl: string }>("/pay", request);
  router.push({ pathname: "/checkout", params: { url: reply.authorizationUrl, returnUrl: reply.returnUrl, title } } as never);
}
