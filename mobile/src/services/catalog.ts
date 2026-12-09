/**
 * Everything the association offers, in one list - the app's map of the
 * website.
 *
 * Each service opens either a screen the app has ("app") or the website's
 * own page, shown inside the app and already signed in ("web", see
 * app/web.tsx). Between the two, every page a member, graduate or patron
 * has on the website is here, so nothing is only on the website any more.
 * When a web page gets a screen of its own, change its target and nothing
 * else moves.
 *
 * Plain data, no React Native, so tests/catalog.test.ts can check it.
 */

import type { Tone } from "../ui/kit";
import { webHref } from "./links";

export type Audience = "MEMBER" | "ALUMNI" | "PATRON";
export type Target = { kind: "app"; route: string } | { kind: "web"; path: string };

export type GroupId = "membership" | "studies" | "support" | "mentorship" | "community" | "patron" | "association" | "admin";

export interface Service {
  id: string;
  title: string;
  description: string;
  /** An Ionicons name. */
  icon: string;
  tone: Tone;
  group: GroupId;
  audiences: Audience[];
  target: Target;
  /** Other words people might search for it by. */
  keywords?: string[];
}

export const GROUPS: { id: GroupId; title: string }[] = [
  { id: "membership", title: "Your membership" },
  { id: "patron", title: "Your patronage" },
  { id: "studies", title: "Studies and careers" },
  { id: "support", title: "Support and rights" },
  { id: "mentorship", title: "Mentorship" },
  { id: "community", title: "Community" },
  { id: "association", title: "The association" },
  { id: "admin", title: "For the executive" },
];

const ALL: Audience[] = ["MEMBER", "ALUMNI", "PATRON"];
const app = (route: string): Target => ({ kind: "app", route });
const web = (path: string): Target => ({ kind: "web", path });

export const SERVICES: Service[] = [
  // --- Students' membership ------------------------------------------------
  { id: "id-card", title: "ID card", description: "Your membership card, saved for use with no signal.", icon: "card", tone: "blue", group: "membership", audiences: ["MEMBER"], target: app("/id-card"), keywords: ["identity", "qr"] },
  { id: "profile", title: "My profile", description: "Your record, and your contact details.", icon: "person-circle", tone: "purple", group: "membership", audiences: ["MEMBER"], target: app("/profile"), keywords: ["phone", "address", "emergency"] },
  { id: "dues", title: "Dues", description: "What you owe this year, and what you've paid.", icon: "wallet", tone: "green", group: "membership", audiences: ["MEMBER"], target: app("/dues"), keywords: ["payment", "fees", "receipt"] },
  { id: "pay-dues", title: "Pay dues", description: "Pay this year's dues securely with Paystack.", icon: "cash", tone: "green", group: "membership", audiences: ["MEMBER"], target: web("/membership/dashboard/dues"), keywords: ["paystack", "momo", "mobile money", "card"] },
  { id: "change-password", title: "Change password", description: "Set a new password for your account.", icon: "key", tone: "orange", group: "membership", audiences: ["MEMBER"], target: web("/membership/dashboard/change-password"), keywords: ["security", "sign in"] },
  { id: "announcements", title: "Announcements", description: "What the association has sent you.", icon: "megaphone", tone: "rose", group: "membership", audiences: ALL, target: app("/announcements"), keywords: ["messages", "notices"] },

  // --- Graduates' membership -----------------------------------------------
  { id: "alumni-dashboard", title: "Alumni dashboard", description: "Your whole alumni portal, as on the website.", icon: "grid", tone: "blue", group: "membership", audiences: ["ALUMNI"], target: web("/alumni/dashboard") },
  { id: "alumni-profile", title: "My profile", description: "Your details, work and what you share with the directory.", icon: "person-circle", tone: "purple", group: "membership", audiences: ["ALUMNI"], target: web("/alumni/profile"), keywords: ["password", "privacy", "directory"] },
  { id: "alumni-records", title: "My records", description: "Your record with the association.", icon: "folder-open", tone: "teal", group: "membership", audiences: ["ALUMNI"], target: web("/alumni/records") },
  { id: "giving", title: "Giving", description: "Support today's students with a gift.", icon: "heart", tone: "rose", group: "membership", audiences: ["ALUMNI"], target: web("/alumni/giving"), keywords: ["donate", "donation"] },

  // --- Patrons -------------------------------------------------------------
  { id: "patron-dashboard", title: "Patron dashboard", description: "Your whole patron portal, as on the website.", icon: "grid", tone: "blue", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard") },
  { id: "patron-messages", title: "Messages", description: "Write to the executive and read their replies.", icon: "chatbubbles", tone: "purple", group: "patron", audiences: ["PATRON"], target: app("/messages") },
  { id: "patron-advocacy", title: "Advocacy", description: "Campaigns and accessibility issues to back.", icon: "flag", tone: "orange", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard/advocacy") },
  { id: "patron-documents", title: "Documents", description: "Papers shared with patrons.", icon: "document-text", tone: "teal", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard/documents") },
  { id: "patron-finances", title: "Finances", description: "How the association's money is raised and spent.", icon: "stats-chart", tone: "green", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard/finances"), keywords: ["donation", "expenses", "report"] },
  { id: "patron-membership", title: "Membership", description: "The association's members, in numbers.", icon: "people", tone: "blue", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard/membership") },
  { id: "patron-events", title: "Patron events", description: "Events for patrons.", icon: "calendar", tone: "rose", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard/events") },
  { id: "patron-search", title: "Search the portal", description: "Find anything in the patron portal.", icon: "search", tone: "purple", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard/search") },
  { id: "patron-account", title: "My account", description: "Your details and password.", icon: "person-circle", tone: "teal", group: "patron", audiences: ["PATRON"], target: web("/patrons/dashboard/account"), keywords: ["password", "profile"] },

  // --- Studies and careers -------------------------------------------------
  { id: "academic", title: "Academic records", description: "Your results and academic history.", icon: "school", tone: "blue", group: "studies", audiences: ["MEMBER"], target: web("/membership/dashboard/academic"), keywords: ["results", "grades", "transcript"] },
  { id: "cv", title: "CV builder", description: "Write an accessible CV and download it.", icon: "document-text", tone: "purple", group: "studies", audiences: ["MEMBER"], target: web("/membership/dashboard/cv"), keywords: ["resume"] },
  { id: "letters", title: "Letters", description: "Request official letters from the association.", icon: "mail", tone: "teal", group: "studies", audiences: ["MEMBER"], target: web("/membership/dashboard/letters"), keywords: ["recommendation", "introduction"] },
  { id: "study-groups", title: "Study groups", description: "Join or start a group to study with.", icon: "people-circle", tone: "orange", group: "studies", audiences: ["MEMBER"], target: web("/membership/dashboard/study-groups") },
  { id: "alumni-cv", title: "CV builder", description: "Write an accessible CV and download it.", icon: "document-text", tone: "purple", group: "studies", audiences: ["ALUMNI"], target: web("/alumni/cv"), keywords: ["resume"] },
  { id: "alumni-letters", title: "Letters", description: "Request official letters from the association.", icon: "mail", tone: "teal", group: "studies", audiences: ["ALUMNI"], target: web("/alumni/letters") },
  { id: "career", title: "Career", description: "Your career, and where it's taking you.", icon: "briefcase", tone: "blue", group: "studies", audiences: ["ALUMNI"], target: web("/alumni/career"), keywords: ["job", "work"] },
  { id: "further-studies", title: "Further studies", description: "Register for postgraduate study.", icon: "school", tone: "green", group: "studies", audiences: ["ALUMNI"], target: web("/alumni/further-studies"), keywords: ["masters", "postgraduate"] },
  { id: "opportunities", title: "Opportunity board", description: "Jobs, internships, scholarships and volunteering.", icon: "rocket", tone: "orange", group: "studies", audiences: ["MEMBER", "ALUMNI"], target: app("/opportunities"), keywords: ["job", "internship", "scholarship", "volunteer"] },

  // --- Support and rights --------------------------------------------------
  { id: "support", title: "Ask for support", description: "Assistive technology, a note-taker, or welfare support.", icon: "hand-left", tone: "green", group: "support", audiences: ["MEMBER"], target: app("/support"), keywords: ["welfare", "help", "note taker", "device"] },
  { id: "barriers", title: "Report a barrier", description: "Anything on campus that stops you taking part.", icon: "warning", tone: "orange", group: "support", audiences: ["MEMBER"], target: app("/barrier-reports"), keywords: ["rights", "accessibility", "complaint"] },
  { id: "assistive-tech", title: "Assistive technology", description: "Tools that help, and how to get them.", icon: "accessibility", tone: "teal", group: "support", audiences: ALL, target: web("/assistive-technology"), keywords: ["screen reader", "braille"] },
  { id: "tutorials", title: "Tech tutorials", description: "Short guides to the technology you use.", icon: "play-circle", tone: "purple", group: "support", audiences: ALL, target: web("/tech-tutorials"), keywords: ["video", "guide", "how to"] },
  { id: "alumni-advocacy", title: "Advocacy", description: "Campaigns for access, and backing them.", icon: "flag", tone: "rose", group: "support", audiences: ["ALUMNI"], target: web("/alumni/advocacy") },

  // --- Mentorship ----------------------------------------------------------
  { id: "mentorship", title: "My mentorships", description: "Conversations, sessions and calls.", icon: "chatbubbles", tone: "purple", group: "mentorship", audiences: ["MEMBER", "ALUMNI"], target: app("/mentorship"), keywords: ["mentor", "call"] },
  { id: "find-mentor", title: "Find a mentor", description: "Read about graduates and ask one to mentor you.", icon: "search", tone: "blue", group: "mentorship", audiences: ["MEMBER"], target: web("/membership/dashboard/mentorship"), keywords: ["mentor", "request"] },
  { id: "mentor-requests", title: "Mentoring requests", description: "Students asking you to mentor them.", icon: "person-add", tone: "blue", group: "mentorship", audiences: ["ALUMNI"], target: web("/alumni/mentorship"), keywords: ["accept", "decline"] },
  { id: "directory", title: "Alumni directory", description: "Graduates who chose to be listed.", icon: "people", tone: "teal", group: "mentorship", audiences: ["MEMBER", "ALUMNI"], target: app("/directory") },

  // --- Community -----------------------------------------------------------
  { id: "news", title: "News", description: "Stories from the association.", icon: "newspaper", tone: "blue", group: "community", audiences: ALL, target: app("/news") },
  { id: "events", title: "Events", description: "What's coming up, and what happened.", icon: "calendar", tone: "rose", group: "community", audiences: ALL, target: app("/events") },
  { id: "member-events", title: "My events", description: "Events for members, and signing up to them.", icon: "calendar-number", tone: "orange", group: "community", audiences: ["MEMBER"], target: web("/membership/dashboard/events"), keywords: ["register", "rsvp"] },
  { id: "alumni-events", title: "Alumni events", description: "Events for graduates.", icon: "calendar-number", tone: "orange", group: "community", audiences: ["ALUMNI"], target: web("/alumni/events") },
  { id: "elections", title: "Elections", description: "Who is standing, and results once published.", icon: "checkbox", tone: "green", group: "community", audiences: ALL, target: app("/elections"), keywords: ["vote", "candidates"] },
  { id: "nomination", title: "Stand for election", description: "Buy a nomination form and stand for office.", icon: "ribbon", tone: "purple", group: "community", audiences: ["MEMBER"], target: web("/membership/dashboard/elections"), keywords: ["candidate", "nomination", "form"] },
  { id: "library", title: "Library", description: "Documents the association has published.", icon: "library", tone: "teal", group: "community", audiences: ALL, target: app("/library"), keywords: ["documents", "constitution"] },

  // --- The association -----------------------------------------------------
  { id: "executive", title: "Our executive", description: "The people who run the association, and our patrons.", icon: "people-circle", tone: "purple", group: "association", audiences: ALL, target: app("/executive"), keywords: ["president", "leadership", "team", "officers"] },
  { id: "about", title: "About ASSN", description: "Who we are, and the executive.", icon: "information-circle", tone: "blue", group: "association", audiences: ALL, target: web("/about"), keywords: ["executive", "history", "mission"] },
  { id: "contact", title: "Contact us", description: "Phone, email, and where to find us.", icon: "call", tone: "green", group: "association", audiences: ALL, target: web("/contact"), keywords: ["phone", "email", "office"] },
  { id: "donate", title: "Donate", description: "Support students with special needs.", icon: "gift", tone: "rose", group: "association", audiences: ALL, target: web("/donate"), keywords: ["give", "money"] },
  { id: "allies", title: "Allies", description: "Organisations that stand with us.", icon: "ribbon", tone: "orange", group: "association", audiences: ALL, target: web("/allies"), keywords: ["partners"] },
  { id: "patrons", title: "Our patrons", description: "The people who back the association.", icon: "star", tone: "purple", group: "association", audiences: ["MEMBER", "ALUMNI"], target: web("/patrons") },
  { id: "search", title: "Search the website", description: "Find anything the association has published.", icon: "search", tone: "teal", group: "association", audiences: ALL, target: web("/search") },

  // --- The executive -------------------------------------------------------
  { id: "admin", title: "Admin dashboard", description: "For executives: sign in with your admin account.", icon: "shield-checkmark", tone: "blue", group: "admin", audiences: ALL, target: web("/admin/login"), keywords: ["executive", "manage", "admin"] },
];

export function servicesFor(audience: Audience): Service[] {
  return SERVICES.filter((s) => s.audiences.includes(audience));
}

/** Groups in order, each with its services for this person; empty groups left out. */
export function groupedServicesFor(audience: Audience): { id: GroupId; title: string; services: Service[] }[] {
  const mine = servicesFor(audience);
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
  MEMBER: ["id-card", "dues", "mentorship", "support", "barriers", "opportunities", "elections", "cv", "letters"],
  ALUMNI: ["mentorship", "mentor-requests", "opportunities", "directory", "alumni-cv", "alumni-letters", "alumni-events", "giving", "career"],
  PATRON: ["patron-messages", "patron-advocacy", "patron-documents", "patron-finances", "patron-events", "patron-membership", "patron-search", "library", "about"],
};

export function quickActionsFor(audience: Audience): Service[] {
  const mine = servicesFor(audience);
  return QUICK[audience].map((id) => mine.find((s) => s.id === id)).filter((s): s is Service => Boolean(s));
}

/** The route to push for a service: its own screen, or the website inside the app. */
export function hrefFor(service: Service): string {
  return service.target.kind === "app" ? service.target.route : webHref(service.target.path, service.title);
}
