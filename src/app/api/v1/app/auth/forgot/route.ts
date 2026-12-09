import { type NextRequest } from "next/server";
import { z } from "zod";
import { appError, appFieldErrors, appJson } from "@/lib/api/app-request";
import { checkRateLimit, clientIpFrom } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/lib/services/membership-service";
import { requestAlumniPasswordReset } from "@/lib/services/alumni-service";
import { requestPatronPasswordReset } from "@/lib/services/patron-service";
import { requestAppPasswordReset } from "@/lib/services/app-password-reset-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * "I've forgotten my password", from the app.
 *
 * From app 1.7.0 ({ via: "code" }) this emails a six-digit code which
 * the app takes with the new password (./reset), so it all happens in the
 * app; see app-password-reset-service. Older apps get what they always
 * got: each portal's own email, with a link to set the password on the
 * website. Either way the answer is the same whether or not an account
 * exists, so it can't be used to find out who is registered.
 *
 * The rate limits share their keys with the website's forms, so asking
 * from the app can't be used to get round them.
 */

const schema = z.object({
  email: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() : ""),
    z.string().min(1, "Enter your email address").email("Enter a valid email address"),
  ),
  via: z.enum(["code", "link"]).optional().default("link"),
});

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
  const { email, via } = parsed.data;

  const ip = clientIpFrom(request.headers);
  const [ipLimit, member, alumni, patron] = await Promise.all([
    checkRateLimit(`app-forgot-password:ip:${ip}`, { max: 10, windowSeconds: 600 }),
    checkRateLimit(`forgot-password:email:${email}`, { max: 3, windowSeconds: 600 }),
    checkRateLimit(`alumni-forgot-password:email:${email}`, { max: 3, windowSeconds: 600 }),
    checkRateLimit(`patron-reset:email:${email}`, { max: 3, windowSeconds: 3600 }),
  ]);
  if (!ipLimit.allowed) return appError("Too many attempts. Please wait a few minutes and try again.", 429, "rate_limited");

  if (via === "code") {
    const byEmail = await checkRateLimit(`app-reset-code:email:${email}`, { max: 3, windowSeconds: 900 });
    if (byEmail.allowed) {
      try {
        await requestAppPasswordReset(email);
      } catch (err) {
        console.error("[app-forgot-password]", err);
      }
    }
    return appJson({
      message: "If that address belongs to an account, we've emailed it a 6-digit code. Enter it below with your new password.",
    });
  }

  const site = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const results = await Promise.allSettled([
    member.allowed ? requestPasswordReset(email, `${site}/membership/reset-password`) : Promise.resolve(),
    alumni.allowed ? requestAlumniPasswordReset(email, `${site}/alumni/reset-password`) : Promise.resolve(),
    patron.allowed ? requestPatronPasswordReset(email) : Promise.resolve(),
  ]);
  for (const result of results) {
    if (result.status === "rejected") console.error("[app-forgot-password]", result.reason);
  }

  return appJson({
    message:
      "If that address belongs to an account, a link to set a new password is on its way. It opens on the website; come back and sign in once it's set.",
  });
}
