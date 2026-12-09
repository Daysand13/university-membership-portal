import { type NextRequest } from "next/server";
import { appJson, requireAppAudience } from "@/lib/api/app-request";
import { searchPatronPortal } from "@/lib/services/patron-insights-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The Patrons' Portal search: graduates, documents, announcements, campaigns, issues and news. */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (query.length < 2) return appJson({ query, results: null });
  return appJson({ query, results: await searchPatronPortal(query) });
}
