import { Linking } from "react-native";
import { router } from "expo-router";
import { SITE_URL } from "../config";
import { destinationFor } from "../push/routes";

function siteHost(): string | null {
  try {
    return new URL(SITE_URL).host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * Opens a link from the association's content - an event's registration
 * link, an opening's application page. A link to one of the association's
 * own pages opens that page's screen in the app; anything else (a form on
 * another site, a vendor's download page) goes to the phone, which is
 * where somebody expects another organisation's page to open.
 */
export function openLink(url: string) {
  try {
    const parsed = new URL(url);
    const host = siteHost();
    if (host && parsed.host.replace(/^www\./, "") === host) {
      router.push(destinationFor(`${parsed.pathname}${parsed.search}`) as never);
      return;
    }
  } catch {
    return;
  }
  Linking.openURL(url).catch(() => undefined);
}
