/**
 * What the in-app website (app/web.tsx) does with each page it is asked to
 * open. Plain functions, so tests/web-rules.test.ts can hold them.
 *
 *  - The association's own pages load in place.
 *  - Its files (a CV, a letter, a receipt, the ID card PDF) go to the
 *    phone's browser, which can save them: a WebView can't show a PDF.
 *  - Paystack loads in place, and so does whatever its payment leads to (a
 *    bank's card check), until the person is back on the association's
 *    site - otherwise a payment would be thrown out to the browser halfway.
 *  - Anything inside a frame on a page (a call, a map) loads: the page put
 *    it there.
 *  - Anything else - another site, an email address, a phone number - goes
 *    to the phone, which knows what to do with it.
 */

export type NavigationDecision = "load" | "download" | "outside";

/** The website's routes that answer with a file rather than a page. */
const FILES = /^\/api\/(?:(?:membership|alumni)\/cv|membership\/id-card|(?:membership|alumni)\/letters\/[^/]+|dues\/receipt\/[^/]+)\/?$/;
const PAYMENT_DOMAINS = ["paystack.com", "paystack.co"];

export function siteHostOf(siteUrl: string): string {
  return new URL(siteUrl).host.replace(/^www\./, "");
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function isSiteUrl(url: string, siteHost: string): boolean {
  const u = parse(url);
  return Boolean(u && /^https?:$/.test(u.protocol) && u.host.replace(/^www\./, "") === siteHost);
}

export function isPaymentUrl(url: string): boolean {
  const u = parse(url);
  return Boolean(
    u && u.protocol === "https:" && PAYMENT_DOMAINS.some((d) => u.host === d || u.host.endsWith(`.${d}`)),
  );
}

export function decideNavigation(
  url: string,
  options: { siteHost: string; isTopFrame: boolean; inPayment: boolean },
): NavigationDecision {
  if (/^(about|data|blob):/i.test(url)) return "load";
  const u = parse(url);
  if (!u || !/^https?:$/.test(u.protocol)) return "outside";
  if (!options.isTopFrame) return "load";
  if (isSiteUrl(url, options.siteHost)) {
    return FILES.test(u.pathname) || /\.pdf$/i.test(u.pathname) ? "download" : "load";
  }
  if (isPaymentUrl(url)) return "load";
  if (options.inPayment && u.protocol === "https:") return "load";
  return "outside";
}

/** "Dues | Association of ..." -> "Dues": the part before the site's name. */
export function pageTitle(documentTitle: string | undefined, fallback: string): string {
  if (!documentTitle || /^https?:/i.test(documentTitle)) return fallback;
  return documentTitle.split(" | ")[0].trim() || fallback;
}
