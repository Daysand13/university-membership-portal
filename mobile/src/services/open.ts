import { router } from "expo-router";
import { webHref } from "./links";

/** Opens a page of the website inside the app, already signed in. */
export function openWebPage(path: string, title?: string) {
  router.push(webHref(path, title) as never);
}
