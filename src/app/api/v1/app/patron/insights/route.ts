import { type NextRequest } from "next/server";
import { appJson, requireAppAudience } from "@/lib/api/app-request";
import {
  getLevelDistribution,
  getMembershipGrowth,
  getMembershipOverview,
  getMentorshipSummary,
} from "@/lib/services/patron-insights-service";
import { getAdvocacyCounts } from "@/lib/services/advocacy-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What a patron sees of the association's membership: the numbers behind the Patrons' Portal dashboard and Membership page. */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const [overview, growth, levels, mentorship, advocacy] = await Promise.all([
    getMembershipOverview(),
    getMembershipGrowth(6),
    getLevelDistribution(),
    getMentorshipSummary(),
    getAdvocacyCounts(),
  ]);
  return appJson({
    overview,
    growth,
    levels,
    mentorship: { mentors: mentorship.mentors, byIndustry: mentorship.byIndustry.slice(0, 8) },
    advocacy,
  });
}
