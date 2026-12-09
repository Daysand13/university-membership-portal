/**
 * Everything the association offers, in one list: the app's map of what
 * the website does.
 *
 * Every service opens one of the app's own screens. Nothing opens the
 * website: whatever a member, graduate or patron can do there, they can
 * do here.
 *
 * Each idea appears once. A thing that already has a place of its own -
 * News and Events in the tab bar, the person's details and password in
 * the You tab, finding a mentor inside Mentorship, standing for election
 * inside Elections - is `searchOnly`: typing its name in Services still
 * finds it, but it isn't shown a second time as a tile.
 *
 * Plain data, no React Native, so tests/catalog.test.ts can check it.
 */

import type { Tone } from "../ui/kit";

export type Audience = "MEMBER" | "ALUMNI" | "PATRON";

export type GroupId = "membership" | "patron" | "studies" | "support" | "mentorship" | "community" | "association";

export interface Service {
  id: string;
  title: string;
  description: string;
  /** An Ionicons name. */
  icon: string;
  tone: Tone;
  group: GroupId;
  audiences: Audience[];
  /** The app screen it opens. */
  route: string;
  /** Other words people might search for it by. */
  keywords?: string[];
  /** Found by searching, but not shown as a tile: it has a place of its own elsewhere. */
  searchOnly?: boolean;
}

export const GROUPS: { id: GroupId; title: string }[] = [
  { id: "membership", title: "Your membership" },
  { id: "patron", title: "Your patronage" },
  { id: "studies", title: "Studies and careers" },
  { id: "support", title: "Support and rights" },
  { id: "mentorship", title: "Mentorship" },
  { id: "community", title: "Community" },
  { id: "association", title: "The association" },
];

const ALL: Audience[] = ["MEMBER", "ALUMNI", "PATRON"];
const LEARNERS: Audience[] = ["MEMBER", "ALUMNI"];

export const SERVICES: Service[] = [
  // --- Membership ----------------------------------------------------------
  { id: "id-card", title: "ID card", description: "Your membership card, saved for use with no signal.", icon: "card", tone: "blue", group: "membership", audiences: ["MEMBER"], route: "/id-card", keywords: ["identity", "qr"] },
  { id: "dues", title: "Dues", description: "Pay this year's dues, and get your receipts.", icon: "wallet", tone: "green", group: "membership", audiences: ["MEMBER"], route: "/dues", keywords: ["pay", "payment", "fees", "receipt", "paystack", "momo", "mobile money", "card"] },
  { id: "records", title: "My records", description: "How you graduated, and every programme on file.", icon: "folder-open", tone: "teal", group: "membership", audiences: ["ALUMNI"], route: "/records", keywords: ["graduation", "qualification", "transcript"] },
  { id: "announcements", title: "Announcements", description: "What the association has sent you.", icon: "megaphone", tone: "rose", group: "membership", audiences: ALL, route: "/announcements", keywords: ["messages", "notices"] },

  // In the You tab; found here by searching.
  { id: "profile", title: "My details", description: "Your contact details, and for graduates your work.", icon: "person-circle", tone: "purple", group: "membership", audiences: ALL, route: "/profile", keywords: ["profile", "phone", "address", "career", "job", "work", "employer", "directory", "account"], searchOnly: true },
  { id: "password", title: "Change password", description: "Set a new password for your account.", icon: "key", tone: "orange", group: "membership", audiences: ALL, route: "/account/password", keywords: ["security", "sign in"], searchOnly: true },

  // --- Patrons -------------------------------------------------------------
  { id: "patron-messages", title: "Messages", description: "Write to the executive and read their replies.", icon: "chatbubbles", tone: "purple", group: "patron", audiences: ["PATRON"], route: "/messages", keywords: ["executive", "conversation"] },
  { id: "patron-broadcasts", title: "Write to members", description: "A message to the members, sent after the executive reviews it.", icon: "send", tone: "blue", group: "patron", audiences: ["PATRON"], route: "/patron/broadcasts", keywords: ["broadcast", "announce", "email members"] },
  { id: "patron-advocacy", title: "Advocacy", description: "Campaigns to endorse, and accessibility issues to act on.", icon: "flag", tone: "orange", group: "patron", audiences: ["PATRON"], route: "/advocacy", keywords: ["campaign", "issue", "endorse"] },
  { id: "patron-documents", title: "Documents", description: "Papers shared with patrons, and sharing your own.", icon: "document-text", tone: "teal", group: "patron", audiences: ["PATRON"], route: "/patron/documents", keywords: ["governance", "minutes", "upload"] },
  { id: "patron-finances", title: "Finances", description: "How the association's money is raised and spent.", icon: "stats-chart", tone: "green", group: "patron", audiences: ["PATRON"], route: "/patron/finances", keywords: ["donation", "expenses", "report", "accounts"] },
  { id: "patron-insights", title: "Membership in numbers", description: "Students, graduates and mentors, in figures.", icon: "people", tone: "blue", group: "patron", audiences: ["PATRON"], route: "/patron/insights", keywords: ["members", "statistics", "growth"] },

  // --- Studies and careers -------------------------------------------------
  { id: "academic", title: "Academic record", description: "Your programme, level and documents on file.", icon: "school", tone: "blue", group: "studies", audiences: ["MEMBER"], route: "/academic", keywords: ["results", "transcript", "programme", "level"] },
  { id: "cv", title: "CV builder", description: "Write an accessible CV and download it.", icon: "document-text", tone: "purple", group: "studies", audiences: LEARNERS, route: "/cv", keywords: ["resume"] },
  { id: "letters", title: "Letters", description: "Write formal letters and download them, laid out properly.", icon: "mail", tone: "teal", group: "studies", audiences: LEARNERS, route: "/letters", keywords: ["application", "introduction", "recommendation"] },
  { id: "study-groups", title: "Study groups", description: "Join or start a group to study with.", icon: "people-circle", tone: "orange", group: "studies", audiences: ["MEMBER"], route: "/study-groups" },
  { id: "further-studies", title: "Further studies", description: "Back at UEW? Register as a student again.", icon: "school", tone: "green", group: "studies", audiences: ["ALUMNI"], route: "/further-studies", keywords: ["masters", "postgraduate", "mphil", "phd"] },
  { id: "opportunities", title: "Opportunity board", description: "Jobs, internships, scholarships and volunteering.", icon: "rocket", tone: "orange", group: "studies", audiences: LEARNERS, route: "/opportunities", keywords: ["job", "internship", "scholarship", "volunteer"] },

  // --- Support and rights --------------------------------------------------
  { id: "support", title: "Ask for support", description: "Assistive technology, a note-taker, or welfare support.", icon: "hand-left", tone: "green", group: "support", audiences: ["MEMBER"], route: "/support", keywords: ["welfare", "help", "note taker", "device"] },
  { id: "barriers", title: "Report a barrier", description: "Anything on campus that stops you taking part.", icon: "warning", tone: "orange", group: "support", audiences: ["MEMBER"], route: "/barrier-reports", keywords: ["rights", "accessibility", "complaint"] },
  { id: "tech", title: "Tech & tutorials", description: "Assistive software, how-to videos, and asking for more.", icon: "accessibility", tone: "teal", group: "support", audiences: ALL, route: "/tech", keywords: ["assistive technology", "screen reader", "braille", "video", "guide", "how to", "software"] },
  { id: "alumni-advocacy", title: "Advocacy", description: "Campaigns for access, and co-signing them.", icon: "flag", tone: "rose", group: "support", audiences: ["ALUMNI"], route: "/advocacy", keywords: ["campaign", "co-sign"] },

  // --- Mentorship ----------------------------------------------------------
  { id: "mentorship", title: "Mentorship", description: "Your mentors or students: messages, sessions and calls.", icon: "chatbubbles", tone: "purple", group: "mentorship", audiences: LEARNERS, route: "/mentorship", keywords: ["mentor", "call", "requests", "accept"] },
  { id: "directory", title: "Alumni directory", description: "Graduates who chose to be listed.", icon: "people", tone: "teal", group: "mentorship", audiences: LEARNERS, route: "/directory", keywords: ["graduates", "network"] },
  // Inside Mentorship; found here by searching.
  { id: "find-mentor", title: "Find a mentor", description: "Read about graduates who mentor, and ask one.", icon: "search", tone: "blue", group: "mentorship", audiences: ["MEMBER"], route: "/mentors", keywords: ["mentor", "request"], searchOnly: true },
  { id: "mentoring", title: "My mentoring", description: "Whether you take students, how many, and when you're free.", icon: "options", tone: "blue", group: "mentorship", audiences: ["ALUMNI"], route: "/mentoring", keywords: ["mentor", "capacity", "availability", "willing"], searchOnly: true },

  // --- Community -----------------------------------------------------------
  { id: "elections", title: "Elections", description: "Who is standing, standing yourself, and results.", icon: "checkbox", tone: "green", group: "community", audiences: ALL, route: "/elections", keywords: ["vote", "candidates", "results"] },
  { id: "library", title: "Library", description: "Documents the association has published.", icon: "library", tone: "teal", group: "community", audiences: ALL, route: "/library", keywords: ["documents", "constitution", "download"] },
  // In the tab bar, or inside Elections; found here by searching.
  { id: "news", title: "News", description: "Stories from the association.", icon: "newspaper", tone: "blue", group: "community", audiences: ALL, route: "/news", searchOnly: true },
  { id: "events", title: "Events", description: "What's coming up, and what happened.", icon: "calendar", tone: "rose", group: "community", audiences: ALL, route: "/events", keywords: ["register", "rsvp"], searchOnly: true },
  { id: "nomination", title: "Stand for election", description: "Buy a nomination form and stand for office.", icon: "ribbon", tone: "purple", group: "community", audiences: ["MEMBER"], route: "/nomination", keywords: ["candidate", "nomination", "form"], searchOnly: true },

  // --- The association -----------------------------------------------------
  { id: "executive", title: "Our executive", description: "The people who run the association, and our patrons.", icon: "people-circle", tone: "purple", group: "association", audiences: ALL, route: "/executive", keywords: ["president", "leadership", "team", "officers", "patrons", "honour roll"] },
  { id: "about", title: "About ASSN", description: "Our mission, values and history, and who can join.", icon: "information-circle", tone: "blue", group: "association", audiences: ALL, route: "/about", keywords: ["history", "mission", "vision"] },
  { id: "contact", title: "Contact us", description: "Call, email, find the office, or write to us.", icon: "call", tone: "green", group: "association", audiences: ALL, route: "/contact", keywords: ["phone", "email", "office", "address"] },
  { id: "give", title: "Give", description: "Support students with special needs with a gift.", icon: "gift", tone: "rose", group: "association", audiences: ALL, route: "/give", keywords: ["donate", "donation", "giving", "money"] },
  { id: "allies", title: "Allies", description: "Organisations and people who stand with us.", icon: "ribbon", tone: "orange", group: "association", audiences: ALL, route: "/allies", keywords: ["partners", "partnership"] },
];

export function servicesFor(audience: Audience): Service[] {
  return SERVICES.filter((s) => s.audiences.includes(audience));
}

/** Groups in order, each with its tiles for this person; empty groups left out. */
export function groupedServicesFor(audience: Audience): { id: GroupId; title: string; services: Service[] }[] {
  const mine = servicesFor(audience).filter((s) => !s.searchOnly);
  return GROUPS.map((g) => ({ ...g, services: mine.filter((s) => s.group === g.id) })).filter((g) => g.services.length > 0);
}

/** Services whose title, description or keywords contain every word typed. */
export function searchServices(audience: Audience, query: string): Service[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return servicesFor(audience);
  return servicesFor(audience).filter((s) => {
    const hay = [s.title, s.description, ...(s.keywords ?? [])].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** The nine shortcuts on the home screen (three rows of three), most used first. */
const QUICK: Record<Audience, string[]> = {
  MEMBER: ["id-card", "dues", "mentorship", "support", "barriers", "opportunities", "cv", "letters", "study-groups"],
  ALUMNI: ["mentorship", "opportunities", "directory", "cv", "letters", "records", "alumni-advocacy", "give", "further-studies"],
  PATRON: ["patron-messages", "patron-broadcasts", "patron-advocacy", "patron-documents", "patron-finances", "patron-insights", "give", "library", "about"],
};

export function quickActionsFor(audience: Audience): Service[] {
  const mine = servicesFor(audience);
  return QUICK[audience].map((id) => mine.find((s) => s.id === id)).filter((s): s is Service => Boolean(s));
}

/** The route to push for a service. */
export function hrefFor(service: Service): string {
  return service.route;
}
