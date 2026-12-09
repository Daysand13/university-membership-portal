import { type NextRequest } from "next/server";
import { appJson, requireAppAudience } from "@/lib/api/app-request";
import {
  getAnnualFinances,
  getDonationTotalsByFund,
  getExpenseAllocation,
  getFinanceTotals,
  getMonthlyFinances,
  listFinancialReports,
} from "@/lib/services/patron-finance-service";
import { formatCedis } from "@/lib/services/document-purchase-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The association's finances as patrons see them: what came in and went
 * out, by month or by year, where the money went, gifts by fund, and the
 * published financial reports (downloaded through /files/link).
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const annual = request.nextUrl.searchParams.get("view") === "annual";

  const [totals, periods, allocation, funds, reports] = await Promise.all([
    getFinanceTotals(),
    annual ? getAnnualFinances(5) : getMonthlyFinances(12),
    getExpenseAllocation(),
    getDonationTotalsByFund(),
    listFinancialReports(),
  ]);
  const money = (pesewas: number) => ({ pesewas, label: formatCedis(pesewas) });

  return appJson({
    view: annual ? "annual" : "monthly",
    totals: {
      raised: money(totals.raised),
      dues: money(totals.dues),
      patronDonations: money(totals.patronDonations),
      otherDonations: money(totals.otherDonations),
      documents: money(totals.documents),
      expenses: money(totals.expenses),
      balance: money(totals.balance),
    },
    periods: periods.map((p) => ({
      key: p.key,
      label: p.label,
      income: money(p.dues + p.patronDonations + p.otherDonations + p.documents),
      expenses: money(p.expenses),
    })),
    allocation: allocation.map((a) => ({ name: a.label, amount: money(a.amountPesewas) })),
    funds: funds.map((f) => ({ name: f.label, amount: money(f.amountPesewas) })),
    reports: reports.map((r) => ({ id: r.id, title: r.title, description: r.description, createdAt: r.createdAt.toISOString() })),
  });
}
