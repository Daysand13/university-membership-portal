# Website and app: what each can do

Status as of 9 December 2026 (app 1.6.0, website at the same commit).

The app and the website use one backend and one database. Every app screen
calls `/api/v1/app/*`, and those routes call the same services the website's
pages and forms call: the same checks, the same emails and the same rate
limits. Nothing is copied, and nothing can drift out of step.

From 1.5.0 nothing on the website is out of the app's reach. A feature the
app has no screen of its own for opens **the website's own page inside the
app, already signed in** (`mobile/app/web.tsx`; how the sign-in is carried
across is in [API.md](API.md#the-website-inside-the-app)). The Services tab
lists every one of them, and `mobile/tests/catalog.test.ts` fails if a page
of a member's, graduate's or patron's portal is added to the website without
a way to reach it from the app.

**Key**

- ✅ The app does it on its own screen.
- 📱 In the app, as the website's page, signed in.
- — Not in the app.

## Account

| | Website | App |
| --- | --- | --- |
| Join (student, graduate, patron) | ✅ | ✅ |
| Sign in, including people with more than one portal | ✅ | ✅ |
| Switching between student, alumni and patron portals, without signing in again | ✅ | ✅ **New in 1.6.0.** On the Home card and in You → Your portals. Website pages inside the app are signed in to all of them. |
| Profile photos: your own, mentors and students, the directory, candidates, executives, people posting openings | ✅ | ✅ **New in 1.6.0.** |
| Sign out, and sign out other phones | ✅ | ✅ |
| Forgotten password | ✅ | ✅ The app sends the link; the new password is set on the website. |
| Change password | ✅ | 📱 **New in 1.5.0** (students: Change password; graduates: on their profile). Patrons have no change-password page on the website either: they use Forgotten password. |
| View and edit profile | ✅ | ✅ Students. 📱 Graduates and patrons. |

## Students

| | Website | App |
| --- | --- | --- |
| Dashboard | ✅ | ✅ Redesigned in 1.5.0. |
| Announcements, news, events, library | ✅ | ✅ |
| Dues: what is owed, what was paid | ✅ | ✅ |
| Dues: paying, and receipts | ✅ Paystack | 📱 **New in 1.5.0.** Paystack opens inside the app; a receipt is saved through the phone's browser. |
| Elections: what is on, candidates, results | ✅ | ✅ |
| Elections: buying a nomination form and standing | ✅ | 📱 **New in 1.5.0.** |
| Voting | At the ASSN Ballot terminal only | At the terminal only, by the association's decision |
| Mentorship: conversations, messages, booking sessions | ✅ | ✅ |
| Mentorship: finding and asking a mentor | ✅ | 📱 **New in 1.5.0.** |
| Mentorship: calls | ✅ | 📱 **New in 1.5.0**, in the app: the microphone and camera are asked for when the call starts. Sharing a screen needs the browser (the "open in browser" button on the call). |
| ID card | ✅ | ✅ Kept on the phone for use with no signal. |
| Support requests, barrier reports | ✅ | ✅ |
| Opportunity board | ✅ | ✅ |
| Academic records, letters, CV builder, study groups, members' events | ✅ | 📱 **New in 1.5.0.** A CV or letter is saved through the phone's browser. |

## Graduates

| | Website | App |
| --- | --- | --- |
| Dashboard | ✅ | ✅ Redesigned in 1.5.0. 📱 The website's alumni dashboard as well. |
| Announcements, events, alumni directory | ✅ | ✅ |
| Mentorship: students, conversations, messages | ✅ | ✅ |
| Mentorship: requests from students; calls | ✅ | 📱 **New in 1.5.0.** |
| Opportunity board | ✅ | ✅ |
| Profile, career, CV, letters, further studies, giving, records, advocacy, alumni events | ✅ | 📱 **New in 1.5.0.** |

## Patrons

| | Website | App |
| --- | --- | --- |
| Join, sign in | ✅ | ✅ |
| News, events, announcements, library | ✅ | ✅ |
| Messages with the executive | ✅ | ✅ |
| Patron dashboard, account, advocacy, documents, finances, membership, patron events, search | ✅ | 📱 **New in 1.5.0.** |

## Everyone

| | Website | App |
| --- | --- | --- |
| The executive and patrons, with photos | ✅ About page | ✅ **New in 1.6.0** (Our executive, and on Home). |
| About, contact, donate, allies, our patrons, assistive technology, tech tutorials, site search | ✅ | 📱 **New in 1.5.0.** |
| Display settings (text size, high contrast, dark mode) and Read Aloud | ✅ | ✅ The website's pages inside the app follow the app's settings. |

## Administrators

Executives reach the admin dashboard from Services → For the executive. It
opens the website's admin sign-in inside the app, and **they sign in there
with their own admin account**: being signed in to the app as a member does
not make anybody an administrator. Every admin permission is still checked
on the server, page by page.

The admin pages pass the responsive audit at phone and tablet sizes. Long
tables and bulk work are still easier on a computer.

## How a notification finds its screen

Notifications carry a website path. `mobile/src/push/routes.ts` turns each
path into a screen the app has, or opens the website's page inside the app.
A notification never lands on a dead screen.

## What the in-app website does with links

`mobile/src/services/web-rules.ts`, tested in `mobile/tests/web-rules.test.ts`:

- The association's pages load in place, with its own header and footer
  hidden (the app has its own) and its accessibility buttons floating.
- Its files (CV, letters, receipts, the ID card PDF) go to the phone's
  browser through a fresh one-time pass, because a WebView cannot show a PDF.
- Paystack, and a bank's card check during a payment, load in place.
- Other sites, email addresses and phone numbers go to the phone.
- Nothing stays signed in: the page is private (incognito), and its session
  lasts two hours at most.
