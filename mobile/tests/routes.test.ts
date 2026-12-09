import { describe, expect, it } from "vitest";
import { destinationFor } from "../src/push/routes";

describe("where a link to the association's site lands in the app", () => {
  it("opens news and events on the app's own screens", () => {
    expect(destinationFor("/news/budget-2027")).toBe("/news/budget-2027");
    expect(destinationFor("/events/sports-day?ref=push")).toBe("/events/sports-day");
  });

  it("opens a mentorship, and its call, in the app from either portal's address", () => {
    expect(destinationFor("/membership/dashboard/mentorship/cm123")).toBe("/mentorship/cm123");
    expect(destinationFor("/alumni/mentorship/cm123")).toBe("/mentorship/cm123");
    expect(destinationFor("/alumni/mentorship")).toBe("/mentorship");
    expect(destinationFor("/membership/dashboard/mentorship/cm123/call")).toBe("/call/cm123");
  });

  it("opens the pages that used to be the website's on the app's screens", () => {
    expect(destinationFor("/membership/dashboard/letters")).toBe("/letters");
    expect(destinationFor("/alumni/letters/cl1/paid")).toBe("/letters/cl1");
    expect(destinationFor("/membership/dashboard/cv")).toBe("/cv");
    expect(destinationFor("/alumni/profile")).toBe("/account/details");
    expect(destinationFor("/patrons/dashboard/finances")).toBe("/patron/finances");
    expect(destinationFor("/patrons/dashboard/advocacy/issues/is1")).toBe("/advocacy/is1");
    expect(destinationFor("/donate")).toBe("/give");
  });

  it("knows a student's own pages", () => {
    expect(destinationFor("/membership/dashboard/dues")).toBe("/dues");
    expect(destinationFor("/membership/dashboard/profile")).toBe("/profile");
    expect(destinationFor("/membership/dashboard/id-card")).toBe("/id-card");
    expect(destinationFor("/membership/dashboard/support")).toBe("/support");
    expect(destinationFor("/membership/dashboard/rights/cm999")).toBe("/barrier-reports");
    expect(destinationFor("/membership/dashboard/rights/new")).toBe("/barrier-reports/new");
  });

  it("opens a patron's conversations in the app", () => {
    expect(destinationFor("/patrons/dashboard/messages")).toBe("/messages");
    expect(destinationFor("/patrons/dashboard/messages/cmthread1")).toBe("/messages/cmthread1");
  });

  it("lands anything it doesn't know on the dashboard, never the website", () => {
    expect(destinationFor("/login")).toBe("/");
    expect(destinationFor("/admin/members")).toBe("/");
    expect(destinationFor("https://evil.example/x")).toBe("/");
  });
});
