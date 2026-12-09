import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GROUPS, SERVICES, groupedServicesFor, hrefFor, quickActionsFor, searchServices, servicesFor, type Audience } from "../src/services/catalog";
import { destinationFor } from "../src/push/routes";

/**
 * The catalog is the app's promise that everything on the website can be
 * done in the app, without the website. These hold it to that: every
 * service opens a screen the app has, every portal page of the website has
 * a screen in the app, and nothing is offered twice.
 */

const MOBILE = resolve(__dirname, "..");
const WEBSITE_APP = resolve(MOBILE, "../src/app");
const AUDIENCES: Audience[] = ["MEMBER", "ALUMNI", "PATRON"];

/** Every page the website serves, as a path ("/alumni/cv"), route groups removed. */
function websitePages(): string[] {
  const pages: string[] = [];
  const walk = (dir: string, segments: string[]) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name === "api") continue;
        walk(full, /^\(.*\)$/.test(name) ? segments : [...segments, name]);
      } else if (name === "page.tsx") {
        pages.push(`/${segments.join("/")}`);
      }
    }
  };
  walk(WEBSITE_APP, []);
  return pages;
}

/** Whether a route ("/letters/abc") is a screen of the app's, dynamic segments included. */
function appScreenExists(route: string): boolean {
  const parts = route.split("?")[0].split("/").filter(Boolean);
  const search = (dir: string, rest: string[]): boolean => {
    if (rest.length === 0) return existsSync(join(dir, "index.tsx"));
    const [head, ...tail] = rest;
    if (tail.length === 0 && existsSync(join(dir, `${head}.tsx`))) return true;
    if (existsSync(join(dir, head)) && statSync(join(dir, head)).isDirectory() && search(join(dir, head), tail)) return true;
    for (const entry of existsSync(dir) ? readdirSync(dir) : []) {
      if (!/^\[.+\](\.tsx)?$/.test(entry)) continue;
      if (tail.length === 0 && entry.endsWith(".tsx")) return true;
      if (!entry.endsWith(".tsx") && search(join(dir, entry), tail)) return true;
    }
    return false;
  };
  return search(join(MOBILE, "app"), parts) || search(join(MOBILE, "app/(tabs)"), parts);
}

const ICONS = JSON.parse(
  readFileSync(join(MOBILE, "node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json"), "utf8"),
) as Record<string, number>;

describe("the services catalog", () => {
  it("gives every service its own id", () => {
    const ids = SERVICES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("opens every service on a screen the app has, never the website", () => {
    expect(SERVICES.filter((s) => !appScreenExists(s.route)).map((s) => s.route)).toEqual([]);
    expect(SERVICES.filter((s) => s.route.startsWith("/web"))).toEqual([]);
  });

  it("uses only icons Ionicons has", () => {
    expect(SERVICES.filter((s) => !(s.icon in ICONS)).map((s) => s.icon)).toEqual([]);
  });

  it("puts every service in a group that exists", () => {
    const groups = new Set(GROUPS.map((g) => g.id));
    expect(SERVICES.filter((s) => !groups.has(s.group))).toEqual([]);
  });

  it("doesn't repeat the tab bar as tiles", () => {
    for (const audience of AUDIENCES) {
      const tiles = groupedServicesFor(audience).flatMap((g) => g.services.map((s) => s.route));
      expect(tiles).not.toContain("/news");
      expect(tiles).not.toContain("/events");
    }
  });

  for (const audience of AUDIENCES) {
    it(`gives ${audience.toLowerCase()} accounts nine quick actions, all theirs, all tiles`, () => {
      const quick = quickActionsFor(audience);
      expect(quick).toHaveLength(9);
      for (const service of quick) {
        expect(service.audiences).toContain(audience);
        expect(service.searchOnly).toBeFalsy();
      }
    });

    it(`shows ${audience.toLowerCase()} accounts each tile once, with no two alike`, () => {
      const tiles = groupedServicesFor(audience).flatMap((g) => g.services);
      expect(tiles.map((s) => s.id).sort()).toEqual(servicesFor(audience).filter((s) => !s.searchOnly).map((s) => s.id).sort());
      const titles = tiles.map((s) => s.title.toLowerCase());
      expect(new Set(titles).size).toBe(titles.length);
      const routes = tiles.map((s) => s.route);
      expect(new Set(routes).size).toBe(routes.length);
    });
  }

  it("has a screen in the app for every page of each portal on the website", () => {
    const portalPages = websitePages().filter(
      (p) =>
        /^\/(membership\/dashboard|alumni|patrons\/dashboard)(\/|$)/.test(p) &&
        !p.includes("[") &&
        !/\/(paid|form-paid)$/.test(p) &&
        !/^\/alumni\/(login|register|forgot-password|reset-password)$/.test(p),
    );
    expect(portalPages.length).toBeGreaterThan(30);
    const unreached = portalPages.filter((p) => {
      const to = destinationFor(p);
      // A portal's own front page is the app's dashboard.
      if (/^\/(membership\/dashboard|alumni|alumni\/dashboard|patrons\/dashboard)$/.test(p)) return to !== "/";
      return to === "/" || !appScreenExists(to);
    });
    expect(unreached).toEqual([]);
  });

  it("has a screen in the app for the association's public pages", () => {
    for (const page of ["/about", "/contact", "/allies", "/donate", "/library", "/search", "/elections", "/news", "/events", "/patrons"]) {
      const to = destinationFor(page);
      expect([page, to, appScreenExists(to)]).toEqual([page, to, true]);
      expect(to).not.toBe("/");
    }
  });

  it("finds services by the words people use for them, tiles or not", () => {
    expect(searchServices("MEMBER", "momo").map((s) => s.id)).toContain("dues");
    expect(searchServices("MEMBER", "resume").map((s) => s.id)).toContain("cv");
    expect(searchServices("MEMBER", "TRANSCRIPT").map((s) => s.id)).toContain("academic");
    expect(searchServices("MEMBER", "find a mentor").map((s) => s.id)).toContain("find-mentor");
    expect(searchServices("ALUMNI", "masters").map((s) => s.id)).toContain("further-studies");
    expect(searchServices("ALUMNI", "career").map((s) => s.id)).toContain("profile");
    expect(searchServices("PATRON", "finances").map((s) => s.id)).toContain("patron-finances");
    expect(searchServices("PATRON", "password").map((s) => s.id)).toContain("password");
    expect(searchServices("ALUMNI", "donate").map((s) => s.id)).toContain("give");
  });

  it("never offers one portal's pages to another", () => {
    expect(searchServices("MEMBER", "finances").map((s) => s.id)).not.toContain("patron-finances");
    expect(searchServices("PATRON", "dues")).toEqual([]);
  });

  it("opens a service on its route", () => {
    expect(hrefFor(SERVICES.find((s) => s.id === "dues")!)).toBe("/dues");
    expect(hrefFor(SERVICES.find((s) => s.id === "cv")!)).toBe("/cv");
  });
});
