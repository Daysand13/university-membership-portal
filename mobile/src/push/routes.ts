/**
 * Where a notification - or a link to one of the association's own pages -
 * takes somebody in the app.
 *
 * Every website page has a screen of its own in the app now, so this
 * always answers with an app screen. A path it doesn't know lands on the
 * dashboard rather than anywhere outside the app.
 */

const ID = "([A-Za-z0-9_-]+)";

const RULES: [RegExp, (m: RegExpExecArray) => string][] = [
  [new RegExp(`^/(news|events)/${ID}$`), (m) => `/${m[1]}/${m[2]}`],
  [/^\/(news|events)$/, (m) => `/${m[1]}`],
  [/^\/(?:membership\/dashboard|alumni|patrons\/dashboard)\/events$/, () => "/events"],

  [new RegExp(`^/(?:membership/dashboard|alumni)/mentorship/${ID}/call(?:/${ID})?$`), (m) => `/call/${m[1]}`],
  [new RegExp(`^/(?:membership/dashboard|alumni)/mentorship/${ID}$`), (m) => `/mentorship/${m[1]}`],
  [/^\/(?:membership\/dashboard|alumni)\/mentorship$/, () => "/mentorship"],

  [/^\/(?:membership\/dashboard|alumni)\/announcements$/, () => "/announcements"],
  [/^\/membership\/dashboard\/dues$/, () => "/dues"],
  [/^\/membership\/dashboard\/profile$/, () => "/profile"],
  [/^\/membership\/dashboard\/id-card$/, () => "/id-card"],
  [/^\/membership\/dashboard\/support(?:\/.*)?$/, () => "/support"],
  [/^\/membership\/dashboard\/rights\/new$/, () => "/barrier-reports/new"],
  [/^\/membership\/dashboard\/rights(?:\/.*)?$/, () => "/barrier-reports"],
  [/^\/membership\/dashboard\/elections(?:\/.*)?$/, () => "/nomination"],
  [/^\/elections$/, () => "/elections"],
  [/^\/membership\/dashboard\/change-password$/, () => "/account/password"],
  [/^\/membership\/dashboard\/academic$/, () => "/academic"],
  [/^\/membership\/dashboard\/study-groups$/, () => "/study-groups"],
  [/^\/(?:membership\/dashboard|alumni)\/cv(?:\/paid)?$/, () => "/cv"],
  [new RegExp(`^/(?:membership/dashboard|alumni)/letters/${ID}(?:/paid)?$`), (m) => `/letters/${m[1]}`],
  [/^\/(?:membership\/dashboard|alumni)\/letters$/, () => "/letters"],

  [/^\/alumni\/opportunities$/, () => "/opportunities"],
  [/^\/alumni\/directory$/, () => "/directory"],
  [/^\/alumni\/profile$/, () => "/account/details"],
  [/^\/alumni\/career$/, () => "/account/details"],
  [/^\/alumni\/records$/, () => "/records"],
  [/^\/alumni\/further-studies$/, () => "/further-studies"],
  [/^\/alumni\/giving$/, () => "/give"],
  [/^\/alumni\/advocacy$/, () => "/advocacy"],

  [new RegExp(`^/patrons/dashboard/messages/${ID}$`), (m) => `/messages/${m[1]}`],
  [/^\/patrons\/dashboard\/messages$/, () => "/messages"],
  [new RegExp(`^/patrons/dashboard/advocacy/issues/${ID}$`), (m) => `/advocacy/${m[1]}`],
  [/^\/patrons\/dashboard\/advocacy(?:\/.*)?$/, () => "/advocacy"],
  [/^\/patrons\/dashboard\/documents$/, () => "/patron/documents"],
  [/^\/patrons\/dashboard\/finances$/, () => "/patron/finances"],
  [/^\/patrons\/dashboard\/membership$/, () => "/patron/insights"],
  [/^\/patrons\/dashboard\/account$/, () => "/account/details"],
  [/^\/patrons\/dashboard\/search$/, () => "/search"],

  [/^\/library$/, () => "/library"],
  [/^\/about$/, () => "/about"],
  [/^\/contact$/, () => "/contact"],
  [/^\/allies$/, () => "/allies"],
  [/^\/(?:tech-tutorials|assistive-technology)$/, () => "/tech"],
  [/^\/donate$/, () => "/give"],
  [/^\/patrons$/, () => "/executive"],
  [/^\/search$/, () => "/search"],
];

export function destinationFor(path: string): string {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  for (const [pattern, to] of RULES) {
    const match = pattern.exec(clean);
    if (match) return to(match);
  }
  return "/";
}
