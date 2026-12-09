import { type NextRequest } from "next/server";
import { PaidDocumentKind } from "@/generated/prisma/client";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import { documentOwners } from "@/lib/api/app-documents";
import { getCv, saveCv } from "@/lib/services/cv-service";
import { hasPaidFor, paidUntil, priceDescription } from "@/lib/services/document-purchase-service";
import { cvHasSubstance, cvSchema } from "@/lib/validations/cv";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The CV builder: the CV as saved, whether it's paid for, and saving it.
 * Paying and downloading go through /pay and /files, like every other
 * paid document.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const owners = documentOwners(auth.actor);
  if (!owners) return appError("The CV builder is for students and graduates.", 403, "wrong_portal");

  const [cv, paid, until] = await Promise.all([
    getCv(owners.owner),
    hasPaidFor(owners.purchase, PaidDocumentKind.CV),
    paidUntil(owners.purchase, PaidDocumentKind.CV),
  ]);
  return appJson({
    cv,
    paid,
    paidUntil: until?.toISOString() ?? null,
    price: priceDescription(owners.purchase.kind, PaidDocumentKind.CV),
    ready: cvHasSubstance(cv),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const owners = documentOwners(auth.actor);
  if (!owners) return appError("The CV builder is for students and graduates.", 403, "wrong_portal");

  const limit = await checkRateLimit(`app-cv:${owners.owner.id}`, { max: 120, windowSeconds: 3600 });
  if (!limit.allowed) return appError("You've saved a lot in a short time. Please wait a while.", 429, "rate_limited");

  const parsed = cvSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return appFieldErrors(
      Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join("."), [issue.message]])),
      first ? `${first.message}${first.path.length > 1 ? ` (${describePath(first.path)})` : ""}` : "Some of your CV couldn't be saved.",
    );
  }
  await saveCv(owners.owner, parsed.data);
  return appJson({ message: "Saved. Your CV is up to date.", ready: cvHasSubstance(parsed.data) });
}

const SECTION: Record<string, string> = {
  education: "Education",
  experience: "Experience",
  skills: "Skills",
  languages: "Languages",
  activities: "Activities",
  referees: "Referees",
};

function describePath(path: PropertyKey[]): string {
  const [section, index] = path;
  const name = SECTION[String(section)] ?? String(section);
  return typeof index === "number" ? `${name}, entry ${index + 1}` : name;
}
