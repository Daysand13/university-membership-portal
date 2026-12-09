import { type NextRequest } from "next/server";
import { confirmPayment } from "@/lib/services/app-payment-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Where Paystack sends somebody who paid from the app. The app's checkout
 * panel stops before this loads and confirms the payment itself; this page
 * is only for the rare case it doesn't (a phone that opened the checkout
 * in a browser), and says to go back to the app.
 */
export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference") ?? request.nextUrl.searchParams.get("trxref") ?? "";
  const result = reference ? await confirmPayment(reference) : null;
  const message = result?.message ?? "Go back to the ASSN app to see how your payment went.";
  const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ASSN payment</title></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1.25rem;color:#14153D;line-height:1.5">
<h1 style="font-size:1.4rem">${result?.status === "SUCCESS" ? "Payment received" : "Payment"}</h1>
<p>${escape(message)}</p><p>You can close this page and return to the ASSN app.</p></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
