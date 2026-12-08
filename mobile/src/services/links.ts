/**
 * The app's route for a page of the website, shown inside the app and
 * signed in (app/web.tsx). Plain string-building, so it can be tested.
 */
export function webHref(path: string, title?: string): string {
  const safe = path.startsWith("/") && !path.startsWith("//") ? path : "/";
  return `/web?path=${encodeURIComponent(safe)}${title ? `&title=${encodeURIComponent(title)}` : ""}`;
}
