# Website and app: what each can do

Status as of 9 December 2026 (app 1.7.0, website at the same commit).

The app and the website use one backend and one database. Every app screen
calls `/api/v1/app/*`, and those routes call the same services the website's
pages and forms call: the same checks, the same emails and the same rate
limits. Nothing is copied, and nothing can drift out of step.

From 1.7.0 **the app never shows or opens the website**. Every page of a
member's, graduate's or patron's portal has a screen of its own in the app.
Paying (Paystack's own checkout, inside the app), files (opened in the
phone's PDF viewer), mentorship calls and resetting a forgotten password
all happen in the app. `mobile/tests/catalog.test.ts` fails if a portal
page is added to the website without a screen in the app, if a service
opens anything but an app screen, or if a tile appears twice.

Links to other organisations (an employer's application page, an ally's
site, a YouTube tutorial) still open in the phone's browser or app, as do
phone numbers and email addresses.

**Key**

- ✅ The app does it on its own screen.
- — Not in the app.

## Account

| | Website | App |
| --- | --- | --- |
| Join (student, graduate, patron) | ✅ | ✅ |
| Sign in, including people with more than one portal | ✅ | ✅ |
| Switching between student, alumni and patron portals, without signing in again | ✅ | ✅ On the Home card. |
| Profile photos: your own, mentors and students, the directory, candidates, executives, people posting openings | ✅ | ✅ |
| Sign out, and sign out other phones | ✅ | ✅ |
| Forgotten password | ✅ A link by email | ✅ **New in 1.7.0:** a 6-digit code by email, and the new password set in the app. |
| Change password | ✅ | ✅ You → Change password. |
| View and edit your details | ✅ | ✅ You → My details (students; graduates with their work; patrons). |

## Students

| | Website | App |
| --- | --- | --- |
| Dashboard | ✅ | ✅ |
| Announcements, news, events, library | ✅ | ✅ Library documents open in the phone's PDF viewer. |
| Dues: what is owed, paying, and receipts | ✅ | ✅ Paystack's checkout inside the app; receipts open in the PDF viewer. |
| Elections: what is on, candidates, results | ✅ | ✅ |
| Elections: buying a nomination form and standing | ✅ | ✅ Elections → Stand for election. |
| Voting | At the ASSN Ballot terminal only | At the terminal only, by the association's decision |
| Mentorship: conversations, messages, booking sessions | ✅ | ✅ |
| Mentorship: finding and asking a mentor; ending one | ✅ | ✅ |
| Mentorship: calls | ✅ | ✅ Voice or video in the app. Sharing a screen is the website's only: a phone's web view can't share its screen. |
| ID card | ✅ | ✅ Kept on the phone for use with no signal. |
| Support requests, barrier reports | ✅ | ✅ |
| Opportunity board | ✅ | ✅ |
| Academic record, letters, CV builder, study groups | ✅ | ✅ Paying for a CV or letter, and opening it, in the app. |
| Members' events | ✅ | ✅ In the Events tab. |

## Graduates

| | Website | App |
| --- | --- | --- |
| Dashboard | ✅ | ✅ |
| Announcements, events, alumni directory | ✅ | ✅ |
| Mentorship: students, requests, conversations, calls, settings | ✅ | ✅ |
| Opportunity board | ✅ | ✅ |
| Profile and career, CV, letters, further studies, giving, records, advocacy | ✅ | ✅ |

## Patrons

| | Website | App |
| --- | --- | --- |
| Join, sign in | ✅ | ✅ |
| News, events, announcements, library | ✅ | ✅ |
| Messages with the executive | ✅ | ✅ |
| Account, advocacy, documents (and uploading them), finances, membership in numbers, writing to members, search | ✅ | ✅ |

## Everyone

| | Website | App |
| --- | --- | --- |
| The executive and patrons, with photos and the honour roll | ✅ About page | ✅ Our executive. |
| About, contact (and its form), giving, allies (and joining), assistive technology and tutorials (and asking for help), search | ✅ | ✅ |
| Display settings (text size, high contrast, dark mode) and Read Aloud | ✅ | ✅ |

## Administrators

The admin dashboard is not in the app. Executives use it on the website,
on a computer, with their own admin account. Being signed in to the app as
a member never makes anybody an administrator.

## How a notification finds its screen

Notifications carry a website path. `mobile/src/push/routes.ts` turns each
path into the app's own screen for it. A path it doesn't know opens the
dashboard: never the website, and never a dead screen.

## Nothing offered twice

Each thing has one place. News and Events are tabs, so they aren't also
tiles; paying dues is on the Dues screen; giving and donating are one
Give screen; switching portal is on the Home card only; finding a mentor
and standing for election are inside Mentorship and Elections. Each
portal's own dashboard and events page on the website are the app's Home
and Events tabs.
