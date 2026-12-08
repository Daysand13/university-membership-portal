import { describe, expect, it } from "vitest";
import { decideNavigation, isSiteUrl, pageTitle, siteHostOf } from "../src/services/web-rules";

const site = siteHostOf("https://www.assnuew.com");
const top = { siteHost: site, isTopFrame: true, inPayment: false };

describe("what the in-app website does with a page", () => {
  it("knows the site with or without www", () => {
    expect(site).toBe("assnuew.com");
    expect(isSiteUrl("https://assnuew.com/about", site)).toBe(true);
    expect(isSiteUrl("https://www.assnuew.com/about", site)).toBe(true);
    expect(isSiteUrl("https://assnuew.com.evil.example/about", site)).toBe(false);
  });

  it("loads the association's pages in place, payment returns included", () => {
    expect(decideNavigation("https://www.assnuew.com/membership/dashboard/cv", top)).toBe("load");
    expect(decideNavigation("https://www.assnuew.com/api/dues/callback?reference=abc", top)).toBe("load");
    expect(decideNavigation("https://www.assnuew.com/api/donations/callback?reference=abc", top)).toBe("load");
  });

  it("sends the association's files to the browser, which can save them", () => {
    for (const path of [
      "/api/membership/cv",
      "/api/alumni/cv",
      "/api/membership/letters/cm1",
      "/api/alumni/letters/cm1",
      "/api/dues/receipt/cm1",
      "/api/membership/id-card?format=pdf",
      "/files/constitution.pdf",
    ]) {
      expect(decideNavigation(`https://www.assnuew.com${path}`, top)).toBe("download");
    }
  });

  it("loads Paystack, and the bank's card check during a payment, in place", () => {
    expect(decideNavigation("https://checkout.paystack.com/abc", top)).toBe("load");
    expect(decideNavigation("https://acs.somebank.example/3ds", { ...top, inPayment: true })).toBe("load");
  });

  it("sends every other site, email address and phone number to the phone", () => {
    expect(decideNavigation("https://acs.somebank.example/3ds", top)).toBe("outside");
    expect(decideNavigation("https://www.youtube.com/watch?v=x", top)).toBe("outside");
    expect(decideNavigation("mailto:info@assnuew.com", top)).toBe("outside");
    expect(decideNavigation("tel:+233200000000", top)).toBe("outside");
    expect(decideNavigation("http://paystack.com.evil.example/", top)).toBe("outside");
  });

  it("loads what a page puts in a frame, such as a call", () => {
    expect(decideNavigation("https://8x8.vc/vpaas-magic-cookie-x/room", { ...top, isTopFrame: false })).toBe("load");
  });

  it("titles the screen with the page's own name", () => {
    expect(pageTitle("Dues | Association of Students with Special Needs", "ASSN")).toBe("Dues");
    expect(pageTitle("https://www.assnuew.com/x", "ASSN")).toBe("ASSN");
    expect(pageTitle(undefined, "CV builder")).toBe("CV builder");
  });
});
