import { type NextRequest } from "next/server";
import { appJson, requireAppActor } from "@/lib/api/app-request";
import { eventSummary, newsSummary } from "@/lib/api/app-shapes";
import { listPublishedNews } from "@/lib/services/news-service";
import { listPublishedEvents } from "@/lib/services/event-service";
import { listPublishedDocuments } from "@/lib/services/document-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** News, events and library documents matching what the person typed: the website's search, for the app. */
export async function GET(request: NextRequest) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (query.length < 2) return appJson({ query, news: [], events: [], documents: [] });

  const q = query.toLowerCase();
  const [news, upcoming, past, documents] = await Promise.all([
    listPublishedNews({ search: query, pageSize: 8 }),
    listPublishedEvents({ when: "upcoming", pageSize: 20 }),
    listPublishedEvents({ when: "past", pageSize: 20 }),
    listPublishedDocuments({ search: query, pageSize: 8 }),
  ]);
  const events = [...upcoming.items, ...past.items]
    .filter((e) => e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q))
    .slice(0, 8);

  return appJson({
    query,
    news: news.items.map((row) => newsSummary(row)),
    events: events.map((row) => eventSummary(row)),
    documents: documents.items.map((d) => ({ id: d.id, title: d.title, description: d.description })),
  });
}
