import { type NextRequest } from "next/server";
import { z } from "zod";
import { appError, appFieldErrors, appJson } from "@/lib/api/app-request";
import { isPasswordStrongEnough, PASSWORD_REQUIREMENTS_MESSAGE } from "@/lib/auth/password";
import { checkRateLimit, clientIpFrom } from "@/lib/rate-limit";
import { ResetCodeError, resetPasswordWithAppCode } from "@/lib/services/app-password-reset-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Setting a new password with the code ../forgot emailed, in the app.
 * Not signed in, by its nature. The code allows five tries; these limits
 * stop anybody working through addresses instead.
 */

const schema = z
  .object({
    email: z.preprocess(
      (value) => (typeof value === "string" ? value.trim().toLowerCase() : ""),
      z.string().min(1, "Enter your email address").email("Enter a valid email address"),
    ),
    code: z.preprocess(
      (value) => (typeof value === "string" ? value.replace(/\D/g, "") : ""),
      z.string().length(6, "Enter the 6-digit code from the email"),
    ),
    newPassword: z.string().trim().refine(isPasswordStrongEnough, PASSWORD_REQUIREMENTS_MESSAGE),
    confirmNewPassword: z.string().trim(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  });

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
  const { email, code, newPassword } = parsed.data;

  const ip = clientIpFrom(request.headers);
  const [byIp, byEmail] = await Promise.all([
    checkRateLimit(`app-reset:ip:${ip}`, { max: 20, windowSeconds: 900 }),
    checkRateLimit(`app-reset:email:${email}`, { max: 10, windowSeconds: 3600 }),
  ]);
  if (!byIp.allowed || !byEmail.allowed) return appError("Too many attempts. Please wait a few minutes and try again.", 429, "rate_limited");

  try {
    const portals = await resetPasswordWithAppCode({ email, code, newPassword });
    return appJson({ portals, message: "Your new password is set." });
  } catch (err) {
    if (err instanceof ResetCodeError) return appFieldErrors({ code: [err.message] }, err.message);
    console.error("[app-reset-password]", err);
    return appError("We couldn't set your password just now. Please try again.", 500);
  }
}
