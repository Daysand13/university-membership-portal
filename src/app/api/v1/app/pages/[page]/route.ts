import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppActor } from "@/lib/api/app-request";
import { checkRateLimit, clientIpFrom, RATE_LIMIT_MESSAGE } from "@/lib/rate-limit";
import { getAboutContent, getActiveSocialLinks, getSiteSettings } from "@/lib/services/content-service";
import { submitContactMessage } from "@/lib/services/contact-service";
import { getAlliesPageSettings, getAlliesStats, listPublicAllies, registerAlly } from "@/lib/services/ally-service";
import { createTechRequest, getAssistiveTechSettings, listPublicSoftware } from "@/lib/services/assistive-software-service";
import { listPublicTutorials } from "@/lib/services/tutorial-service";
import { contactMessageSchema } from "@/lib/validations/content";
import { allySignupSchema, techRequestSchema } from "@/lib/validations/outreach";
import {
  ALLY_TYPES,
  REQUEST_OPERATING_SYSTEMS,
  SOFTWARE_CATEGORIES,
  TECH_REQUEST_KINDS,
  softwareCategoryLabel,
  tutorialSourceLabel,
} from "@/lib/outreach-options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The association's own pages, for the app to draw natively: about,
 * contact, allies, and tech & tutorials. POST sends the page's form -
 * a message, signing up as an ally, asking for software or a tutorial -
 * through the same services the website's forms use.
 */

type Page = "about" | "contact" | "allies" | "tech";
const PAGES: Page[] = ["about", "contact", "allies", "tech"];

export async function GET(request: NextRequest, { params }: { params: Promise<{ page: string }> }) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { page } = await params;
  if (!PAGES.includes(page as Page)) return appError("No such page.", 404, "not_found");

  if (page === "about") {
    const [about, settings] = await Promise.all([getAboutContent(), getSiteSettings()]);
    const section = (title: string, body: string | null | undefined) => (body && body.trim() ? { title, body } : null);
    return appJson({
      title: settings.siteTitle,
      imageUrl: about?.imageUrl ?? null,
      sections: [
        section("Our mission", about?.mission),
        section("Our vision", about?.vision),
        section("Core values", about?.coreValues),
        section("Our history", about?.history),
        section("Objectives", about?.objectives),
        section("A message from the leadership", about?.leadershipMessage),
        section("Who can join", about?.membershipEligibility),
        section("Partners and stakeholders", about?.partnersStakeholders),
      ].filter(Boolean),
    });
  }

  if (page === "contact") {
    const [settings, links] = await Promise.all([getSiteSettings(), getActiveSocialLinks()]);
    return appJson({
      phones: [settings.phonePrimary, settings.phoneSecondary].filter(Boolean),
      emails: [
        settings.generalEmail ? { label: "General enquiries", address: settings.generalEmail } : null,
        settings.membershipEmail ? { label: "Membership", address: settings.membershipEmail } : null,
      ].filter(Boolean),
      physicalAddress: settings.physicalAddress || null,
      postalAddress: settings.postalAddress || null,
      officeHours: settings.officeHours || null,
      socialLinks: links.map((l) => ({ id: l.id, platform: l.platform, name: l.displayName || l.platform, url: l.url })),
    });
  }

  if (page === "allies") {
    const [allies, stats, settings] = await Promise.all([listPublicAllies(), getAlliesStats(), getAlliesPageSettings()]);
    return appJson({
      stats,
      partnershipEmail: settings.partnershipEmail || null,
      types: ALLY_TYPES.map((t) => ({ value: t.value, label: t.label })),
      allies: allies.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        role: a.role,
        organization: a.organization,
        sector: a.sector,
        statement: a.statement ?? a.spotlightQuote ?? null,
        imageUrl: a.imageUrl,
        websiteUrl: a.websiteUrl,
        featured: a.featured,
      })),
    });
  }

  const [software, tutorials, settings] = await Promise.all([listPublicSoftware(), listPublicTutorials(), getAssistiveTechSettings()]);
  return appJson({
    telegramUrl: settings.telegramUrl || null,
    supportEmail: settings.supportEmail || null,
    categories: SOFTWARE_CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
    requestKinds: TECH_REQUEST_KINDS.map((k) => ({ value: k.value, label: k.label, hint: k.hint })),
    operatingSystems: [...REQUEST_OPERATING_SYSTEMS],
    software: software.map((s) => ({
      id: s.id,
      name: s.name,
      logoUrl: s.logoUrl,
      category: softwareCategoryLabel(s.category),
      platforms: s.platforms,
      description: s.description,
      isFree: s.isFree,
      telegramUrl: s.telegramUrl,
      websiteUrl: s.websiteUrl,
    })),
    tutorials: tutorials.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      source: tutorialSourceLabel(t.source),
      youtubeId: t.source === "YOUTUBE" ? t.videoId : null,
      url: t.url,
      thumbnailUrl: t.thumbnailUrl,
      category: t.category ? softwareCategoryLabel(t.category) : null,
      duration: t.durationLabel,
    })),
  });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ page: string }> }) {
  const auth = await requireAppActor(request);
  if ("response" in auth) return auth.response;
  const { actor } = auth;
  const { page } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const ip = clientIpFrom(request.headers);
  const memberId = actor.audience === "MEMBER" ? actor.member.id : null;

  if (page === "contact") {
    const limit = await checkRateLimit(`contact:ip:${ip}`, { max: 5, windowSeconds: 600 });
    if (!limit.allowed) return appError(RATE_LIMIT_MESSAGE, 429, "rate_limited");
    const parsed = contactMessageSchema.safeParse(body);
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    await submitContactMessage(parsed.data);
    return appJson({ message: "Sent. The association will reply by email." });
  }

  if (page === "allies") {
    const limit = await checkRateLimit(`ally-signup:ip:${ip}`, { max: 5, windowSeconds: 600 });
    if (!limit.allowed) return appError(RATE_LIMIT_MESSAGE, 429, "rate_limited");
    const parsed = allySignupSchema.safeParse({ ...body, wantsListing: body.wantsListing === true });
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    await registerAlly({ ...parsed.data, organization: parsed.data.organization?.trim() ? parsed.data.organization.trim() : null });
    return appJson({ message: "Thank you. Check your email to confirm." });
  }

  if (page === "tech") {
    const limit = await checkRateLimit(`tech-request:ip:${ip}`, { max: 5, windowSeconds: 3600 });
    if (!limit.allowed) return appError(RATE_LIMIT_MESSAGE, 429, "rate_limited");
    const parsed = techRequestSchema.safeParse(body);
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    await createTechRequest({
      ...parsed.data,
      operatingSystem: parsed.data.kind === "SOFTWARE" ? (parsed.data.operatingSystem ?? null) : null,
      notes: parsed.data.notes?.trim() ? parsed.data.notes.trim() : null,
      memberId,
    });
    return appJson({ message: "Sent. The association will be in touch." });
  }

  return appError("This page has no form.", 400);
}
