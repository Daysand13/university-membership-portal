import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { linkedFrom } from "@/lib/services/app-portal-service";

/**
 * Moving between portals on a phone without signing in again, and website
 * pages inside the app signed in to all of them.
 *
 *   npx dotenv -e .env.staging.local -- npx vitest run tests/unit/app-portal-switch.test.ts
 */

describe("reading the portals kept on a phone's sign-in", () => {
  it("keeps only well-formed entries", () => {
    expect(linkedFrom(null)).toEqual([]);
    expect(linkedFrom({ audience: "MEMBER", id: "x" })).toEqual([]);
    expect(
      linkedFrom([
        { audience: "MEMBER", id: "m1" },
        { audience: "ADMIN", id: "a1" },
        { audience: "ALUMNI" },
        "PATRON",
        { audience: "PATRON", id: "p1" },
      ]),
    ).toEqual([
      { audience: "MEMBER", id: "m1" },
      { audience: "PATRON", id: "p1" },
    ]);
  });
});

const HAS_DB = Boolean(process.env.TEST_DATABASE_URL);
const suite = HAS_DB ? describe : describe.skip;
const RUN_IP = `198.51.100.${Math.floor(Math.random() * 254) + 1}`;

suite("switching portal on a phone", { timeout: 120_000 }, () => {
  const stamp = randomUUID().slice(0, 8);
  let db: typeof import("@/lib/db").db;
  let userId = "";
  let memberId = "";
  let alumniId = "";
  let patronId = "";

  const request = (path: string, token: string, body?: unknown) =>
    new NextRequest(`https://portal.test/api/v1/app${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-forwarded-for": RUN_IP },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  beforeAll(async () => {
    db = (await import("@/lib/db")).db;
    userId = (
      await db.user.create({
        data: { email: `test-switch-${stamp}@example.com`, passwordHash: "not-used", firstName: "Dual", lastName: "Status" },
      })
    ).id;
    memberId = (
      await db.member.create({
        data: {
          userId,
          firstName: "Dual",
          lastName: "Status",
          email: `test-switch-m-${stamp}@example.com`,
          phone: "0240000000",
          indexNumber: `TSW${stamp.toUpperCase()}`,
          programme: "M.Phil. Special Education",
          department: "Visually Impaired",
          level: "Year 2",
          campus: "Winneba Main Campus",
          yearOfAdmission: 2025,
          gender: "MALE",
          status: "ACTIVE",
          passwordHash: "not-used",
          profileImageUrl: "https://files.example/member.jpg",
        },
      })
    ).id;
    alumniId = (
      await db.alumniProfile.create({
        data: {
          userId,
          fullName: "Dual Status",
          email: `test-switch-a-${stamp}@example.com`,
          phone: "0240000000",
          graduationYear: 2022,
          programme: "B.Ed. Special Education",
          status: "ACTIVE",
          profileImageUrl: "https://files.example/alumni.jpg",
        },
      })
    ).id;
    patronId = (
      await db.patronProfile.create({
        data: {
          fullName: "Not Proven",
          email: `test-switch-p-${stamp}@example.com`,
          phone: "0240000000",
          occupation: "Tester",
          passwordHash: "not-used",
          status: "APPROVED",
        },
      })
    ).id;
  });

  afterAll(async () => {
    await db.appWebHandoff.deleteMany({ where: { subjectId: { in: [memberId, alumniId, patronId] } } });
    await db.mobileDevice.deleteMany({ where: { OR: [{ memberId }, { alumniProfileId: alumniId }, { patronId }] } });
    await db.patronProfile.deleteMany({ where: { id: patronId } });
    await db.alumniProfile.deleteMany({ where: { id: alumniId } });
    await db.member.deleteMany({ where: { id: memberId } });
    await db.user.deleteMany({ where: { id: userId } });
  });

  it("lists both records of one account, with photos, even on a sign-in from before they were kept", async () => {
    const { startAppSession } = await import("@/lib/services/mobile-device-service");
    const { GET } = await import("@/app/api/v1/app/me/route");
    const session = await startAppSession({ audience: "MEMBER", subjectId: memberId });

    const me = (await (await GET(request("/me", session.accessToken))).json()) as {
      portals: { audience: string; id: string; photoUrl: string | null }[];
    };
    expect(me.portals.map((p) => p.audience)).toEqual(["MEMBER", "ALUMNI"]);
    expect(me.portals[1]).toMatchObject({ id: alumniId, photoUrl: "https://files.example/alumni.jpg" });
  });

  it("switches without a password, and the old token turns into the new portal's on refresh", async () => {
    const { startAppSession, refreshAppSession } = await import("@/lib/services/mobile-device-service");
    const { POST } = await import("@/app/api/v1/app/auth/switch/route");
    const me = await import("@/app/api/v1/app/me/route");

    const session = await startAppSession({
      audience: "MEMBER",
      subjectId: memberId,
      linked: [
        { audience: "MEMBER", id: memberId },
        { audience: "ALUMNI", id: alumniId },
      ],
    });

    // A patron record nobody proved is not on offer.
    expect((await POST(request("/auth/switch", session.accessToken, { audience: "PATRON" }))).status).toBe(403);

    const switched = await POST(request("/auth/switch", session.accessToken, { audience: "ALUMNI" }));
    expect(switched.status).toBe(200);
    const body = (await switched.json()) as { identity: { audience: string; id: string }; accessToken: string };
    expect(body.identity).toMatchObject({ audience: "ALUMNI", id: alumniId });

    // The new token is the graduate; the old one is told it has expired.
    const asAlumni = (await (await me.GET(request("/me", body.accessToken))).json()) as { audience: string };
    expect(asAlumni.audience).toBe("ALUMNI");
    const stale = await me.GET(request("/me", session.accessToken));
    expect(stale.status).toBe(401);
    expect(((await stale.json()) as { code: string }).code).toBe("session_expired");

    // The phone's refresh token is unchanged, and now refreshes as the graduate.
    const refreshed = await refreshAppSession({ refreshToken: session.refreshToken });
    expect(refreshed.ok).toBe(true);
    if (refreshed.ok) {
      const after = (await (await me.GET(request("/me", refreshed.session.accessToken))).json()) as { audience: string };
      expect(after.audience).toBe("ALUMNI");
    }
  });

  it("won't switch to a record that is no longer active", async () => {
    const { startAppSession } = await import("@/lib/services/mobile-device-service");
    const { POST } = await import("@/app/api/v1/app/auth/switch/route");
    const session = await startAppSession({ audience: "MEMBER", subjectId: memberId });
    await db.alumniProfile.update({ where: { id: alumniId }, data: { status: "SUSPENDED" } });
    try {
      expect((await POST(request("/auth/switch", session.accessToken, { audience: "ALUMNI" }))).status).toBe(403);
    } finally {
      await db.alumniProfile.update({ where: { id: alumniId }, data: { status: "ACTIVE" } });
    }
  });

  it("signs a page inside the app in to every portal, and the person's account", async () => {
    const { startAppSession } = await import("@/lib/services/mobile-device-service");
    const { POST } = await import("@/app/api/v1/app/web-session/route");
    const { GET } = await import("@/app/app-open/route");
    const session = await startAppSession({ audience: "MEMBER", subjectId: memberId });

    const reply = (await (await POST(request("/web-session", session.accessToken, { path: "/portal" }))).json()) as { url: string };
    const opened = await GET(new NextRequest(reply.url.replace(/^https?:\/\/[^/]+/, "https://portal.test")));
    expect(opened.status).toBe(303);
    const cookies = opened.headers.getSetCookie().map((c) => c.split("=")[0]);
    expect(cookies.sort()).toEqual(["alumni_session", "member_session", "user_session"]);
    for (const cookie of opened.headers.getSetCookie()) expect(cookie).not.toMatch(/Max-Age|Expires/i);
  });
});
