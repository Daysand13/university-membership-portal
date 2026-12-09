import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * The app's own screens for what used to open the website: who may use
 * each one, and that what they save is saved. Against staging.
 *
 *   npx dotenv -e .env.staging.local -- npx vitest run tests/unit/app-native-screens.test.ts
 *
 * Nothing here starts a real payment or sends an email: payment and the
 * public forms are only checked as far as their validation.
 */

const HAS_DB = Boolean(process.env.TEST_DATABASE_URL);
const suite = HAS_DB ? describe : describe.skip;
const RUN_IP = `198.51.100.${Math.floor(Math.random() * 254) + 1}`;

function request(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const headers: Record<string, string> = { "x-forwarded-for": RUN_IP };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  return new NextRequest(`https://portal.test/api/v1/app${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}
const read = async (response: Response) => ({ status: response.status, body: (await response.json()) as Record<string, unknown> });
const page = (p: string) => ({ params: Promise.resolve({ page: p }) });
const withId = (id: string) => ({ params: Promise.resolve({ id }) });

suite("the app's own screens, in place of the website", () => {
  const stamp = randomUUID().slice(0, 8);
  const ids = { member: "", alumni: "", patron: "" };
  const tokens = { student: "", graduate: "", patron: "" };
  let db: typeof import("@/lib/db").db;

  beforeAll(async () => {
    db = (await import("@/lib/db")).db;
    const { startAppSession } = await import("@/lib/services/mobile-device-service");
    ids.member = (
      await db.member.create({
        data: {
          firstName: "Native",
          lastName: "Screens",
          email: `test-app-native-${stamp}@example.com`,
          phone: "0240000000",
          indexNumber: `TAN${stamp.toUpperCase()}`,
          programme: "B.Ed. Special Education",
          department: "Visually Impaired",
          level: "Level 300",
          campus: "Winneba Main Campus",
          yearOfAdmission: 2023,
          gender: "FEMALE",
          status: "ACTIVE",
          passwordHash: "not-a-real-hash",
        },
      })
    ).id;
    ids.alumni = (
      await db.alumniProfile.create({
        data: {
          fullName: "Kojo Native-Graduate",
          email: `test-app-native-${stamp}-alumni@example.com`,
          phone: "0240000000",
          passwordHash: "not-a-real-hash",
          graduationYear: 2018,
          programme: "B.Ed. Special Education",
          status: "ACTIVE",
        },
      })
    ).id;
    ids.patron = (
      await db.patronProfile.create({
        data: {
          fullName: "Native Patron",
          email: `test-app-native-${stamp}-patron@example.com`,
          phone: "0240000000",
          occupation: "Engineer",
          passwordHash: "not-a-real-hash",
          status: "APPROVED",
        },
      })
    ).id;
    tokens.student = (await startAppSession({ audience: "MEMBER", subjectId: ids.member })).accessToken;
    tokens.graduate = (await startAppSession({ audience: "ALUMNI", subjectId: ids.alumni })).accessToken;
    tokens.patron = (await startAppSession({ audience: "PATRON", subjectId: ids.patron })).accessToken;
  });

  afterAll(async () => {
    await db.mobileDevice.deleteMany({ where: { OR: [{ memberId: ids.member }, { alumniProfileId: ids.alumni }, { patronId: ids.patron }] } });
    await db.studyGroupMember.deleteMany({ where: { memberId: ids.member } });
    await db.studyGroup.deleteMany({ where: { createdByMemberId: ids.member } });
    await db.memberLetter.deleteMany({ where: { OR: [{ memberId: ids.member }, { alumniProfileId: ids.alumni }] } });
    await db.memberCv.deleteMany({ where: { OR: [{ memberId: ids.member }, { alumniProfileId: ids.alumni }] } });
    if (ids.patron) await db.patronProfile.deleteMany({ where: { id: ids.patron } });
    if (ids.alumni) await db.alumniProfile.deleteMany({ where: { id: ids.alumni } });
    if (ids.member) await db.member.deleteMany({ where: { id: ids.member } });
  });

  it("keeps each portal's screens to that portal", async () => {
    const academic = await import("@/app/api/v1/app/academic/route");
    const finances = await import("@/app/api/v1/app/patron/finances/route");
    const mentoring = await import("@/app/api/v1/app/mentoring/route");
    const cv = await import("@/app/api/v1/app/cv/route");
    const advocacy = await import("@/app/api/v1/app/advocacy/route");

    expect((await academic.GET(request("/academic", { token: tokens.student }))).status).toBe(200);
    expect((await academic.GET(request("/academic", { token: tokens.patron }))).status).toBe(403);
    expect((await finances.GET(request("/patron/finances", { token: tokens.student }))).status).toBe(403);
    expect((await mentoring.GET(request("/mentoring", { token: tokens.student }))).status).toBe(403);
    expect((await cv.GET(request("/cv", { token: tokens.patron }))).status).toBe(403);
    expect((await advocacy.GET(request("/advocacy", { token: tokens.student }))).status).toBe(403);
    expect((await academic.GET(request("/academic"))).status).toBe(401);
  });

  it("shows patrons the finances and membership figures", async () => {
    const finances = await read(await (await import("@/app/api/v1/app/patron/finances/route")).GET(request("/patron/finances", { token: tokens.patron })));
    expect(finances.status).toBe(200);
    expect(finances.body.view).toBe("monthly");
    expect((finances.body.totals as { balance: { label: string } }).balance.label).toMatch(/GH/);
    const insights = await read(await (await import("@/app/api/v1/app/patron/insights/route")).GET(request("/patron/insights", { token: tokens.patron })));
    expect(insights.status).toBe(200);
    expect(typeof (insights.body.overview as { totalMembers: number }).totalMembers).toBe("number");
  });

  it("refuses a wrong current password without changing anything", async () => {
    const { POST } = await import("@/app/api/v1/app/account/route");
    const reply = await read(
      await POST(request("/account", { method: "POST", token: tokens.student, body: { action: "password", currentPassword: "wrong-one", newPassword: "A-much-better-Passw0rd!", confirmNewPassword: "A-much-better-Passw0rd!" } })),
    );
    expect(reply.status).toBe(422);
    expect((reply.body.fieldErrors as Record<string, string[]>).currentPassword).toBeTruthy();
    const after = await db.member.findUniqueOrThrow({ where: { id: ids.member }, select: { passwordHash: true } });
    expect(after.passwordHash).toBe("not-a-real-hash");
  });

  it("saves a graduate's details and work in one go", async () => {
    const { GET, POST } = await import("@/app/api/v1/app/account/route");
    const saved = await read(
      await POST(
        request("/account", {
          method: "POST",
          token: tokens.graduate,
          body: { action: "details", fullName: "Kojo Native-Graduate", phone: "0241112222", bio: "", directoryVisible: true, profession: "Teacher", currentPosition: "Head of Inclusion", currentOrganization: "Winneba SHS", industry: "Education", currentLocation: "Winneba", country: "Ghana", linkedinUrl: "", websiteUrl: "" },
        }),
      ),
    );
    expect(saved.status).toBe(200);
    const view = await read(await GET(request("/account", { token: tokens.graduate })));
    expect((view.body.career as { currentPosition: string }).currentPosition).toBe("Head of Inclusion");
    expect((view.body.profile as { directoryVisible: boolean }).directoryVisible).toBe(true);

    const badLink = await read(await POST(request("/account", { method: "POST", token: tokens.graduate, body: { action: "details", fullName: "Kojo", phone: "0241112222", linkedinUrl: "not a link" } })));
    expect(badLink.status).toBe(422);
    expect((badLink.body.fieldErrors as Record<string, string[]>).linkedinUrl).toBeTruthy();
  });

  it("lets a student start, see and close a study group", async () => {
    const { GET, POST } = await import("@/app/api/v1/app/study-groups/route");
    const started = await POST(request("/study-groups", { method: "POST", token: tokens.student, body: { action: "create", name: `Braille club ${stamp}`, focus: "SPE 301", description: "", meetingInfo: "Thursdays" } }));
    expect(started.status).toBe(200);
    const list = await read(await GET(request("/study-groups", { token: tokens.student })));
    const mine = (list.body.groups as { id: string; name: string; isMine: boolean }[]).find((g) => g.name === `Braille club ${stamp}`);
    expect(mine?.isMine).toBe(true);
    const closed = await POST(request("/study-groups", { method: "POST", token: tokens.student, body: { action: "close", groupId: mine!.id } }));
    expect(closed.status).toBe(200);
  });

  it("saves a CV, and won't hand out its file until it's paid for", async () => {
    const cv = await import("@/app/api/v1/app/cv/route");
    const link = await import("@/app/api/v1/app/files/link/route");
    const before = await read(await cv.GET(request("/cv", { token: tokens.student })));
    expect(before.body.paid).toBe(false);
    const saved = await read(
      await cv.POST(request("/cv", { method: "POST", token: tokens.student, body: { ...(before.body.cv as object), headline: "Special educator", education: [{ institution: "UEW", qualification: "BEd", details: "", startMonth: "2023-09", endMonth: "", current: true }] } })),
    );
    expect(saved.status).toBe(200);
    expect(saved.body.ready).toBe(true);
    const refused = await read(await link.POST(request("/files/link", { method: "POST", token: tokens.student, body: { kind: "cv" } })));
    expect(refused.status).toBe(402);
    const badEntry = await read(await cv.POST(request("/cv", { method: "POST", token: tokens.student, body: { ...(before.body.cv as object), education: [{ institution: "" }] } })));
    expect(badEntry.status).toBe(422);
    expect(Object.keys(badEntry.body.fieldErrors as object)).toContain("education.0.institution");
  });

  it("writes, edits and deletes a letter, and keeps it to its writer", async () => {
    const list = await import("@/app/api/v1/app/letters/route");
    const one = await import("@/app/api/v1/app/letters/[id]/route");
    const link = await import("@/app/api/v1/app/files/link/route");
    const start = await read(await list.GET(request("/letters", { token: tokens.graduate })));
    const blank = start.body.blank as Record<string, string>;
    expect(blank.senderName).toBe("Kojo Native-Graduate");
    const letter = { ...blank, title: `Test letter ${stamp}`, salutation: "Dear Sir/Madam,", closing: "Yours faithfully,", body: "I am writing to ask for a placement in your school for the coming term, as part of my work." };
    const created = await read(await list.POST(request("/letters", { method: "POST", token: tokens.graduate, body: letter })));
    expect(created.status).toBe(200);
    const id = created.body.id as string;

    expect((await one.GET(request(`/letters/${id}`, { token: tokens.student }), withId(id))).status).toBe(404);
    const updated = await one.POST(request(`/letters/${id}`, { method: "POST", token: tokens.graduate, body: { letter: { ...letter, subject: "Placement" } } }), withId(id));
    expect(updated.status).toBe(200);
    expect((await read(await link.POST(request("/files/link", { method: "POST", token: tokens.graduate, body: { kind: "letter", id } })))).status).toBe(402);
    expect((await read(await link.POST(request("/files/link", { method: "POST", token: tokens.student, body: { kind: "letter", id } })))).status).toBe(404);
    const removed = await one.POST(request(`/letters/${id}`, { method: "POST", token: tokens.graduate, body: { action: "delete" } }), withId(id));
    expect(removed.status).toBe(200);
  });

  it("checks a payment request before going anywhere near Paystack", async () => {
    const { POST } = await import("@/app/api/v1/app/pay/route");
    expect((await POST(request("/pay", { method: "POST", token: tokens.student, body: { for: "nonsense" } }))).status).toBeGreaterThanOrEqual(400);
    expect((await POST(request("/pay", { method: "POST", token: tokens.patron, body: { for: "dues" } }))).status).toBeGreaterThanOrEqual(400);
    expect((await POST(request("/pay", { method: "POST", token: tokens.graduate, body: { for: "letter", letterId: "no-such-letter" } }))).status).toBeGreaterThanOrEqual(400);
    const tooLittle = await read(await POST(request("/pay", { method: "POST", token: tokens.graduate, body: { for: "gift", amount: "0", fund: "GENERAL" } })));
    expect(tooLittle.status).toBe(422);
  });

  it("serves the association's pages, and checks their forms", async () => {
    const pages = await import("@/app/api/v1/app/pages/[page]/route");
    for (const p of ["about", "contact", "allies", "tech"]) {
      expect((await pages.GET(request(`/pages/${p}`, { token: tokens.patron }), page(p))).status).toBe(200);
    }
    expect((await pages.GET(request("/pages/admin", { token: tokens.patron }), page("admin"))).status).toBe(404);
    const contact = await read(await pages.POST(request("/pages/contact", { method: "POST", token: tokens.student, body: { name: "", email: "nope" } }), page("contact")));
    expect(contact.status).toBe(422);
    const tech = await read(await pages.POST(request("/pages/tech", { method: "POST", token: tokens.student, body: { kind: "SOFTWARE" } }), page("tech")));
    expect(tech.status).toBe(422);
  });

  it("searches what's published, and a patron's portal", async () => {
    const search = await import("@/app/api/v1/app/search/route");
    const patronSearch = await import("@/app/api/v1/app/patron/search/route");
    const short = await read(await search.GET(request("/search?q=a", { token: tokens.student })));
    expect(short.body.news).toEqual([]);
    const real = await read(await search.GET(request("/search?q=student", { token: tokens.student })));
    expect(Array.isArray(real.body.events)).toBe(true);
    expect((await patronSearch.GET(request("/patron/search?q=student", { token: tokens.student }))).status).toBe(403);
    const portal = await read(await patronSearch.GET(request("/patron/search?q=student", { token: tokens.patron })));
    expect(portal.body.results).toBeTruthy();
  });

  it("lists mentors for a student, and asks for a real note", async () => {
    const mentors = await import("@/app/api/v1/app/mentors/route");
    const list = await read(await mentors.GET(request("/mentors", { token: tokens.student })));
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body.mentors)).toBe(true);
    const short = await read(await mentors.POST(request("/mentors", { method: "POST", token: tokens.student, body: { alumniId: ids.alumni, requestNote: "hi" } })));
    expect(short.status).toBe(422);
  });

  it("thanks patrons on the executive page, and gives giving to everybody", async () => {
    const team = await read(await (await import("@/app/api/v1/app/team/route")).GET());
    expect(Array.isArray(team.body.honorRoll)).toBe(true);
    const giving = await import("@/app/api/v1/app/giving/route");
    const asStudent = await read(await giving.GET(request("/giving", { token: tokens.student })));
    expect(asStudent.body.canGiveAnonymously).toBe(false);
    const asPatron = await read(await giving.GET(request("/giving", { token: tokens.patron })));
    expect(asPatron.body.canGiveAnonymously).toBe(true);
  });

  it("checks a patron's broadcast before the executive sees it", async () => {
    const { GET, POST } = await import("@/app/api/v1/app/patron/broadcasts/route");
    const list = await read(await GET(request("/patron/broadcasts", { token: tokens.patron })));
    expect((list.body.audiences as unknown[]).length).toBeGreaterThan(0);
    const empty = await read(await POST(request("/patron/broadcasts", { method: "POST", token: tokens.patron, body: { action: "send", subject: "Hi", message: "" } })));
    expect(empty.status).toBe(422);
    expect((empty.body.fieldErrors as Record<string, string[]>).message).toBeTruthy();
  });
});
