import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GROUPS,
  SERVICES,
  groupedServicesFor,
  hrefFor,
  quickActionsFor,
  searchServices,
  servicesFor,
  type Audience,
} from "../src/services/catalog";

/**
 * The catalog is the app's promise that nothing on the website is out of
 * reach. These hold it to that: every website page it names is a real page
 * of the website in this repository, every screen it names is a screen the
 * app has, and every icon is one Ionicons draws.
 */

const MOBILE = resolve(__dirname, "..");
const WEBSITE_APP = resolve(MOBILE, "../src/app");
const AUDIENCES: Audience[] = ["MEMBER", "ALUMNI", "PATRON"];

/** Every page the website serves, as a path ("/alumni/cv"), route groups removed. */
function websitePages(): Set<string> {
  const pages = new Set<string>();
  const walk = (dir: string, segments: string[]) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name === "api") continue;
        walk(full, /^\(.*\)$/.test(name) ? segments : [...segments, name]);
      } else if (name === "page.tsx") {
        pages.add(`/${segments.join("/")}`);
      }
    }
  };
  walk(WEBSITE_APP, []);
  return pages;
}

function appScreenExists(route: string): boolean {
  const candidates = [`app${route}.tsx`, `app${route}/index.tsx`, `app/(tabs)${route}.tsx`];
  return candidates.some((file) => existsSync(join(MOBILE, file)));
}

const ICONS = JSON.parse(
  readFileSync(join(MOBILE, "node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json"), "utf8"),
) as Record<string, number>;

describe("the services catalog", () => {
  it("gives every service its own id", () => {
    const ids = SERVICES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("points every website service at a real page of the website", () => {
    const pages = websitePages();
    expect(pages.size).toBeGreaterThan(50);
    const missing = SERVICES.filter((s) => s.target.kind === "web")
      .map((s) => (s.target.kind === "web" ? s.target.path.split("?")[0] : ""))
      .filter((path) => !pages.has(path));
    expect(missing).toEqual([]);
  });

  it("points every app service at a screen the app has", () => {
    const missing = SERVICES.filter((s) => s.target.kind === "app")
      .map((s) => (s.target.kind === "app" ? s.target.route : ""))
      .filter((route) => !appScreenExists(route));
    expect(missing).toEqual([]);
  });

  it("uses only icons Ionicons has", () => {
    expect(SERVICES.filter((s) => !(s.icon in ICONS)).map((s) => s.icon)).toEqual([]);
  });

  it("puts every service in a group that exists", () => {
    const groups = new Set(GROUPS.map((g) => g.id));
    expect(SERVICES.filter((s) => !groups.has(s.group))).toEqual([]);
  });

  for (const audience of AUDIENCES) {
    it(`gives ${audience.toLowerCase()} accounts nine quick actions, all theirs`, () => {
      const quick = quickActionsFor(audience);
      expect(quick).toHaveLength(9);
      for (const service of quick) expect(service.audiences).toContain(audience);
    });

    it(`shows ${audience.toLowerCase()} accounts every service of theirs, once, in groups`, () => {
      const grouped = groupedServicesFor(audience).flatMap((g) => g.services.map((s) => s.id));
      expect(grouped.sort()).toEqual(servicesFor(audience).map((s) => s.id).sort());
    });
  }

  it("reaches every page of each portal on the website", () => {
    const pages = [...websitePages()];
    const reached = new Set(SERVICES.map((s) => (s.target.kind === "web" ? s.target.path : "")));
    // A portal's pages that the app has its own screens for, or that are
    // steps inside another page (a paid receipt, a single letter).
    const native = [
      "/membership/dashboard/announcements",
      "/membership/dashboard/id-card",
      "/membership/dashboard/profile",
      "/membership/dashboard/rights",
      "/membership/dashboard/rights/new",
      "/membership/dashboard/support",
      "/alumni/announcements",
      "/alumni/directory",
      "/alumni/opportunities",
      "/patrons/dashboard/messages",
    ];
    const portalPages = pages.filter(
      (p) =>
        /^\/(membership\/dashboard|alumni|patrons\/dashboard)\//.test(p) &&
        !p.includes("[") &&
        !/\/(paid|form-paid)$/.test(p) &&
        !/^\/alumni\/(login|register|forgot-password|reset-password)$/.test(p),
    );
    const unreached = portalPages.filter((p) => !reached.has(p) && !native.includes(p));
    expect(unreached).toEqual([]);
  });

  it("finds services by the words people use for them", () => {
    expect(searchServices("MEMBER", "momo").map((s) => s.id)).toContain("pay-dues");
    expect(searchServices("MEMBER", "resume").map((s) => s.id)).toContain("cv");
    expect(searchServices("MEMBER", "TRANSCRIPT").map((s) => s.id)).toContain("academic");
    expect(searchServices("ALUMNI", "masters").map((s) => s.id)).toContain("further-studies");
    expect(searchServices("PATRON", "finances").map((s) => s.id)).toContain("patron-finances");
  });

  it("never offers one portal's pages to another", () => {
    expect(searchServices("MEMBER", "finances").map((s) => s.id)).not.toContain("patron-finances");
    expect(searchServices("PATRON", "dues")).toEqual([]);
  });

  it("opens app services on their screen and website services inside the app", () => {
    const dues = SERVICES.find((s) => s.id === "dues")!;
    const cv = SERVICES.find((s) => s.id === "cv")!;
    expect(hrefFor(dues)).toBe("/dues");
    expect(hrefFor(cv)).toBe("/web?path=%2Fmembership%2Fdashboard%2Fcv&title=CV%20builder");
  });
});
