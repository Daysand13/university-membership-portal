import { describe, expect, it } from "vitest";
import { destinationFor } from "../src/push/routes";
import { webHref } from "../src/services/links";

describe("where a website link lands in the app", () => {
  it("opens news and events on the app's own screens", () => {
    expect(destinationFor("/news/budget-2027")).toEqual({ kind: "app", route: "/news/budget-2027" });
    expect(destinationFor("/events/sports-day?ref=push")).toEqual({ kind: "app", route: "/events/sports-day" });
  });

  it("opens a mentorship conversation in the app, from either portal's address", () => {
    expect(destinationFor("/membership/dashboard/mentorship/cm123")).toEqual({ kind: "app", route: "/mentorship/cm123" });
    expect(destinationFor("/alumni/mentorship/cm123")).toEqual({ kind: "app", route: "/mentorship/cm123" });
    expect(destinationFor("/alumni/mentorship")).toEqual({ kind: "app", route: "/mentorship" });
  });

  it("sends a call to the website, where the meeting runs", () => {
    expect(destinationFor("/membership/dashboard/mentorship/cm123/call")).toEqual({
      kind: "web",
      path: "/membership/dashboard/mentorship/cm123/call",
    });
  });

  it("opens anything the app has no screen for on the website, rather than a dead page", () => {
    expect(destinationFor("/membership/dashboard/letters")).toEqual({ kind: "web", path: "/membership/dashboard/letters" });
    expect(destinationFor("/login")).toEqual({ kind: "web", path: "/login" });
  });

  it("knows the screens it does have under their website names", () => {
    expect(destinationFor("/membership/dashboard/dues")).toEqual({ kind: "app", route: "/dues" });
    expect(destinationFor("/membership/dashboard/announcements")).toEqual({ kind: "app", route: "/announcements" });
    expect(destinationFor("/elections")).toEqual({ kind: "app", route: "/elections" });
  });

  it("opens a student's own pages - profile, card, support, barrier reports - in the app", () => {
    expect(destinationFor("/membership/dashboard/profile")).toEqual({ kind: "app", route: "/profile" });
    expect(destinationFor("/membership/dashboard/id-card")).toEqual({ kind: "app", route: "/id-card" });
    expect(destinationFor("/membership/dashboard/support")).toEqual({ kind: "app", route: "/support" });
    expect(destinationFor("/membership/dashboard/rights/cm999")).toEqual({ kind: "app", route: "/barrier-reports" });
    expect(destinationFor("/membership/dashboard/rights/new")).toEqual({ kind: "app", route: "/barrier-reports/new" });
  });

  it("opens a graduate's profile as the website's page, since the app's profile screen is a student's", () => {
    expect(destinationFor("/alumni/profile")).toEqual({ kind: "web", path: "/alumni/profile" });
  });

  it("opens the directory and the library in the app", () => {
    expect(destinationFor("/alumni/directory")).toEqual({ kind: "app", route: "/directory" });
    expect(destinationFor("/library")).toEqual({ kind: "app", route: "/library" });
  });

  it("turns a website page into the in-app page's route, and refuses anything off the site", () => {
    expect(webHref("/membership/dashboard/cv", "CV builder")).toBe("/web?path=%2Fmembership%2Fdashboard%2Fcv&title=CV%20builder");
    expect(webHref("/alumni/letters?tab=paid")).toBe("/web?path=%2Falumni%2Fletters%3Ftab%3Dpaid");
    expect(webHref("//evil.example/x")).toBe("/web?path=%2F");
    expect(webHref("https://evil.example/x")).toBe("/web?path=%2F");
  });

  it("opens the opportunity board and a patron's conversations in the app", () => {
    expect(destinationFor("/alumni/opportunities")).toEqual({ kind: "app", route: "/opportunities" });
    expect(destinationFor("/patrons/dashboard/messages")).toEqual({ kind: "app", route: "/messages" });
    expect(destinationFor("/patrons/dashboard/messages/cmthread1")).toEqual({ kind: "app", route: "/messages/cmthread1" });
  });
});
