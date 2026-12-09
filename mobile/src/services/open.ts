import { Linking } from "react-native";
import { router } from "expo-router";
import { SITE_URL } from "../config";
import { webHref } from "./links";
import { isSiteUrl, siteHostOf } from "./web-rules";

const SITE_HOST = siteHostOf(SITE_URL);

/** Opens a page of the website inside the app, already signed in. */
export function openWebPage(path: string, title?: string) {
  router.push(webHref(path, title) as never);
}

/**
 * Opens a link from the association's content - an event's registration
 * link, an opening's application page. One on the association's own site
 * opens inside the app, signed in, rather than in a browser that asks the
 * person to sign in again; anything else goes to the phone.
 */
export function openLink(url: string, title?: string) {
  if (isSiteUrl(url, SITE_HOST)) {
    const u = new URL(url);
    openWebPage(`${u.pathname}${u.search}`, title);
    return;
  }
  Linking.openURL(url).catch(() => undefined);
}
