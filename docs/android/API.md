# The app's API

Everything the Android app talks to lives under `/api/v1/app/`, beside the
ballot terminals' `/api/v1/`. It reuses the website's services rather than
repeating their rules, so the two can never disagree about who may see what.

Every reply is JSON and every reply has an `ok`:

```json
{ "ok": true,  "news": [ … ] }
{ "ok": false, "error": "Please sign in.", "code": "no_token" }
```

`error` is written to be shown to a member as it stands. `code` is for the
app to branch on.

## Signing in

`POST /api/v1/app/auth/login`

```json
{ "identifier": "220010345", "password": "…",
  "device": { "deviceName": "Tecno Spark 10", "appVersion": "1.0.0", "androidSdk": 33 } }
```

An index number or an email address, exactly as the website's unified
sign-in accepts. Three possible answers:

- **One portal** — tokens, and who they belong to.
- **Two portals** (somebody who is both a student and a graduate) —
  `{ "ok": true, "chooseFrom": [ … ] }`. The app shows the choice and calls
  again with `"audience": "MEMBER" | "ALUMNI" | "PATRON"`.
- **No** — `401`, with one message for a wrong password and an unknown
  account alike. Telling them apart is how somebody discovers which
  addresses exist.

Limited to 8 attempts per identifier and 40 per address in ten minutes, the
same as the website. The app is not a quieter door into the same building.

## Staying signed in

`POST /api/v1/app/auth/refresh` — `{ "refreshToken": "…" }`

An access token lasts **15 minutes**; a refresh token lasts **60 days** of
use. Each refresh returns a new pair and the old refresh token stops
working, so a phone holds exactly one.

Presenting a spent one means it has been copied, and every session in that
family is cut off. The honest phone is asked to sign in again, which is the
right outcome: something has gone wrong and it is better to be sure.

`POST /api/v1/app/auth/logout` — ends this phone only, and takes its Firebase
address with it. A phone with no valid session still gets `ok: true`; there
is nothing the person could do about it.

## When a request is refused

| `code` | What the app should do |
|---|---|
| `no_token` | Send them to sign in — unless the request *carried* a token, in which case it was lost in transit (a redirect drops it) and is a problem to retry, not a session ending |
| `session_expired` | Refresh once, then retry the request |
| `invalid_fields` | A form needs correcting; `fieldErrors` has the message for each box |
| `device_revoked` | Sign out and clear the tokens |
| `account_inactive` | Sign out, and say the account is not active |
| `wrong_audience` | A bug in the app — it asked for another portal's data |
| `rate_limited` | Wait, and say so |

`account_inactive` is checked on **every** request against the database, not
taken from the token. Suspending somebody takes effect at once.

## What there is so far

| Method and path | Sign-in needed | What it gives |
|---|---|---|
| `GET /news?page&pageSize&category&q` | No | Published articles, newest first |
| `GET /news/{slug}` | No | One article, plus three related |
| `GET /events?when=upcoming\|past&page` | No | Published events |
| `GET /events/{slug}` | No | One event |
| `GET /me` | Yes | The signed-in person, as the app shows them |
| `GET /devices` | Yes | Their signed-in phones |
| `POST /devices` | Yes | Register the Firebase address and preferences |
| `GET /version?build&sdk` | No | Whether to update — see below |
| `POST /web-session` | Yes | For apps before 1.7.0 only — see below |
| `POST /auth/switch` | Yes | Move to another of the person's portals without a password — see below |
| `GET /team` | No | The executive and patrons, with photos, as on the About page |

News and events are open without signing in on the server, exactly like the
website's pages. The app itself shows them only once somebody has signed in,
as the dashboard's tabs — that is a choice about the app, not a protection,
and nothing here depends on it. Only PUBLISHED rows come back, through the
same calls the website makes: a draft cannot leak here without leaking there
first.

`pageSize` is capped at 40 and `page` at 500. Each list says `hasMore`, so an
infinite scroll never has to work out for itself whether page 9 of 8 exists.

### Joining

| Method and path | Sign-in needed | What it does |
|---|---|---|
| `GET /join/options` | No | Every list the sign-up forms offer, from the same place the website's forms read them |
| `POST /join/upload` | No | A signed, short-lived address to put a passport photo or medical report, and a ticket for it |
| `POST /join/student` | No | An undergraduate or postgraduate application (`track`), waiting for review |
| `POST /join/alumni` | No | A graduate's alumni account — active at once, and answered like a sign-in, with tokens |
| `POST /join/patron` | No | A patron's application, waiting for approval |

Every check is the website's own: both front doors call
`src/lib/services/registration-service.ts`. Rate limits use the website's
keys, so an address has one allowance, not two. The student route has no
hidden-field bot trap (meaningless in an app); what stands in for it is the
medical report, which is required, and whose ticket can only be had by
uploading a file through `/join/upload`.

The address the app is built against must be the one that answers —
`https://www.assnuew.com`. The bare domain redirects, and a redirect to
another host drops the Authorization header from every signed-in request.
`npm run verify` refuses to bundle against an address that redirects.

### Mentorship and account recovery

| Method and path | Sign-in needed | What it does |
|---|---|---|
| `POST /auth/forgot` | No | A reset code by email; see [Forgotten passwords](#forgotten-passwords-in-the-app) |
| `GET /mentorship` | Student or graduate | Their mentors, or their students, with unread and "in a call now" |
| `GET /mentorship/{id}` | Student or graduate | One conversation: messages, sessions, recent calls, and a waiting request's note. Opening it marks it read. |
| `POST /mentorship/{id}/messages` | Student or graduate | `{ body }` - the same service, email and rate limit as the website's reply box |

A mentorship is found through the person asking, so someone else's id answers
404. Calls run in the app's own call screen (`/mentorship/{id}/call`).

### A student's own record, requests and card

| Method and path | Sign-in needed | What it does |
|---|---|---|
| `GET /profile`, `POST /profile` | Student | Their record, and saving phone, region, address and emergency contact (the website's editable fields, same service and confirmation email) |
| `GET /support`, `POST /support` | Student | Their support requests and the types on offer; asking for one (the website's schema and limit) |
| `POST /support/{id}/withdraw` | Student | Withdraws one nobody has looked at |
| `GET /barrier-reports`, `POST /barrier-reports` | Student | Their reports and the categories; filing one with up to 3 evidence tickets |
| `POST /barrier-reports/upload` | Student | A signed address and ticket for one piece of evidence (photo, PDF, voice note) |
| `POST /barrier-reports/{id}/withdraw` | Student | Withdraws one nobody has picked up |
| `GET /id-card` | Student | `ready` with both sides as base64 PNG and the details as text, or `dues_unpaid` with the reason |
| `POST /mentorship/{id}/sessions` | Student or graduate | `{ scheduledFor: "YYYY-MM-DDTHH:MM", topic }` in Ghana time |

Everything is found through the person asking: another student's request or
report answers 409, and a graduate's token on a student route answers 403.

### The opportunity board, and patrons' messages

| Method and path | Sign-in needed | What it does |
|---|---|---|
| `GET /opportunities` | Student or graduate | Approved, unexpired openings; for a graduate also their own postings and where each stands |
| `POST /opportunities` | Graduate | Posts an opening for review (the website's schema: a link or email to apply is required) |
| `POST /opportunities/{id}/withdraw` | Graduate | Withdraws their own opening while it is still pending |
| `GET /patron-messages`, `POST /patron-messages` | Patron | Their conversations and the contacts on offer; starting one (recipient must be from the list) |
| `GET /patron-messages/{id}`, `POST /patron-messages/{id}` | Patron | Reading one (marks replies read) and replying |

## Everything else, on the app's own screens

From app 1.7.0 there is no website inside the app: every page of each
portal has a screen of its own, backed by the routes below. They call the
same services the website's pages and forms call, with the same checks,
emails and limits. A request for something that isn't the caller's answers
403 (wrong portal) or 404 (not theirs).

| Method and path | Who | What it does |
|---|---|---|
| `POST /auth/forgot` with `{ email, via: "code" }` | Anyone | Emails a 6-digit code (see below). Without `via`, the website's reset links, for apps before 1.7.0. |
| `POST /auth/reset` | Anyone | `{ email, code, newPassword, confirmNewPassword }`: sets the new password with the code |
| `GET /account`, `POST /account` | Anyone signed in | Their details; `action`: `password`, `details` (graduate: profile and work in one), `profile` (patron), `career` |
| `POST /pay` | Depends on `for` | `{ for: "dues" \| "cv" \| "letter" \| "nomination-form" \| "gift", ... }`: starts a Paystack payment, returns `{ authorizationUrl, returnUrl }` |
| `POST /pay/verify` | Anyone signed in | `{ reference }`: `{ status: SUCCESS \| FAILED \| UNKNOWN, message }`, recording it as the website's webhook would |
| `GET /pay/return` | — | Where Paystack returns to; the app's checkout stops before it loads. A plain page saying to go back to the app. |
| `POST /files/link` | Owner | `{ kind, id }` for `dues-receipt`, `cv`, `letter`, `patron-document`, `library-document`: a two-minute link the app downloads and opens in the phone's PDF viewer. A CV or letter that hasn't been paid for answers 402. |
| `GET /files/{token}` | The link | The file, checked again |
| `GET /academic` | Student | Their academic record |
| `GET /study-groups`, `POST /study-groups` | Student | `action`: `create`, `join`, `leave`, `close` |
| `GET /cv`, `POST /cv` | Student or graduate | The CV builder: the CV, whether it's paid for, and saving it (entry errors as `education.0.institution`) |
| `GET /letters`, `POST /letters`; `GET /letters/{id}`, `POST /letters/{id}` | Student or graduate | Letters: list and a blank to start from; create; read, save (`{ letter }`) or `{ action: "delete" }` |
| `GET /mentors`, `POST /mentors` | Student | Mentors who are taking students; asking one, with a note |
| `GET /mentoring`, `POST /mentoring` | Graduate | Their mentoring figures and settings |
| `POST /mentorship/{id}` | Either side | `action`: `respond` (mentor accepts or declines), `session` (held or cancelled), `end` |
| `GET /mentorship/{id}/call`, `POST /mentorship/{id}/call` | Either side | The call: `join` gives the meeting details the app's call screen opens; `checkin` every 45 seconds; `leave` |
| `GET /elections/nomination`, `POST /elections/nomination` | Student | Standing for election: whether the form is paid for, and submitting it |
| `GET /alumni/records`, `POST /alumni/records` | Graduate | Their records; `action`: `add`, `remove` |
| `GET /alumni/further-studies`, `POST /alumni/further-studies` | Graduate | Applying to study again, prefilled from what is known |
| `GET /giving` | Anyone signed in | The funds and what can be given to; giving itself is `POST /pay` with `for: "gift"` |
| `GET /advocacy`, `POST /advocacy` | Graduate or patron | Campaigns and issues; `action`: `endorse`, `issue-action`, `withdraw` |
| `GET /patron/finances?view=monthly\|annual` | Patron | Income, spending, allocation, funds and published reports |
| `GET /patron/insights` | Patron | Membership in numbers |
| `GET /patron/documents?q`, `POST /patron/documents` | Patron | Documents for patrons, and their own uploads; `action`: `upload` (with a ticket from `POST /patron/upload`), `delete` |
| `GET /patron/broadcasts`, `POST /patron/broadcasts` | Patron | Messages to members, sent once the executive approves; `action`: `send`, `withdraw` |
| `GET /patron/search?q` | Patron | Search across the patrons' portal |
| `GET /search?q` | Anyone signed in | News, events and library documents |
| `GET /pages/{about\|contact\|allies\|tech}`, `POST` the same | Anyone signed in | The association's pages; POST is the contact form, joining as an ally, or asking for tech help |

### Forgotten passwords, in the app

`POST /auth/forgot` with `via: "code"` emails a six-digit code to the
address, if it has an account (the answer is the same either way). The
code is kept only as an HMAC (`app_password_reset_codes`), works for 30
minutes, allows five tries between all callers, and a new code replaces
the old one. `POST /auth/reset` takes it with the new password, which is
set on **every** account on the address (student, alumni, patron) and the
website's own outstanding reset links for them are retired. Each portal
then sends its usual "your password was changed" email. Limits: three
codes per address per 15 minutes; ten resets per address an hour and 20
per IP per 15 minutes.

### The website pass, for older apps

`POST /web-session` and the website's `/app-open` (a one-time pass that
opened a website page signed in) stay for apps before 1.7.0, which showed
the website for screens they didn't have. 1.7.0 never calls them, and they
can go once no phone runs an older app.

## More than one portal

Somebody can be a student and a graduate at once, and the same email and
password can open a patron's record too. They prove the password once, at
sign-in; what it proved is kept on the phone's sign-in
(`mobile_devices.linkedIdentities`). A student and a graduate record of the
same account (`userId`) count as proved together, as on the website, so a
phone signed in before 1.6.0 can switch between them as well.

`GET /me` lists them as `portals` (audience, label, name, photo), the
current one included. `POST /auth/switch` with `{ "audience": "ALUMNI" }`
moves the phone's sign-in there and answers with the new `identity` and an
`accessToken`. The phone keeps its refresh token, which now refreshes into
the new portal; it isn't rotated, because a refresh already on its way would
then look like a stolen token. An access token from before the switch is
answered as `session_expired`, so the app quietly refreshes it.

Refused (403) for a portal nobody proved, or a record since suspended or no
longer approved. 30 switches every ten minutes per phone.

## Photos

Every person the app shows comes with their photo where they have one
(public R2 links), and the app falls back to initials:

- `GET /me`: the person's own (students and graduates; patrons have none).
- Mentorship: `otherPhotoUrl` on the list and on a conversation.
- `GET /alumni` (the directory) and `GET /elections` (candidates): `photoUrl`.
- `GET /opportunities`: `postedByPhotoUrl`.
- `GET /patron-messages`: `executives` (who holds each office, with photos);
  a conversation: `executive`, the person in the office it was addressed to.
  Replies still come from the executive as a team.
- `GET /team`: the executive and patrons, as on the About page.

## Notifications

`POST /devices` with `{ "pushToken": "…", "preferences": { "news": true } }`,
once after the person allows notifications and again whenever Firebase
rotates the token — which it does on its own schedule.

`"pushToken": null` means stop sending to this phone. That is not the same as
signing out, and members should have both.

The server sends when an administrator publishes:

| What | When |
|---|---|
| News | The article becomes PUBLISHED |
| Event | The event becomes PUBLISHED |
| Event changed | Its date or venue moves after people were already told |

Once each, whatever happens afterwards — publishing, unpublishing and
publishing again all run through the same code, and `push_dispatches` is what
stops four notifications about one article. Rewording a description sends
nothing.

Each notification carries `data.path` (`/news/agm-2026`), a website path.
`mobile/src/push/routes.ts` turns it into the app's own screen for that
page (`/membership/dashboard/letters` → the Letters screen); a path it
doesn't know opens the dashboard. It never opens the website.

## Updating the app

`GET /api/v1/app/version?build=140&sdk=33` — open without signing in,
because an app too old to sign in must still be able to update itself.

```json
{ "ok": true, "action": "offer", "release": {
  "version": "1.4.0", "buildNumber": 141,
  "apkUrl": "…", "sha256": "…", "sizeBytes": 28000000,
  "changelog": "…", "minimumBuild": 0, "minAndroidSdk": 26 } }
```

| `action` | The app should |
|---|---|
| `none` | Say nothing |
| `offer` | Offer it, with a Later button |
| `require` | Insist — the old build is below `minimumBuild` |
| `unsupported-device` | Say this phone's Android is too old, and stop asking |

`require` is for a security fix or a change that breaks the old app's calls,
and nothing else: it stops somebody on a poor connection in the middle of
what they were doing.

The phone checks the SHA-256 of what it downloads before it does anything
with it. From 1.7.0 that check runs in native code (`mobile/modules/
file-hash`, Kotlin, streaming the file) and takes a second or two; older
apps read the whole APK into JavaScript first, which is why their install
prompt came long after the download reached 100%. 1.7.0's APK also carries
only the ARM libraries phones use, which makes the download smaller. Android then checks the signing certificate itself before allowing
the install — that is the check that actually stops somebody else's APK
replacing this one, and it is Android's, not ours.

## What is not here, deliberately

- **No voting.** Elections and published results can be read. No ballot is
  ever cast from a phone; ASSN Ballot's supervised terminal is the only way
  a vote is taken.
- **No admin in the app.** The admin dashboard is the website's, used on a
  computer with an executive's own admin account. From 1.7.0 the app has no
  way into it, and a member's app session never becomes an admin's.
- **No secrets in the app.** No database credentials, no R2 keys, no Firebase
  server key, no signing key. Anything inside an APK should be assumed
  readable by anyone who wants to read it.
