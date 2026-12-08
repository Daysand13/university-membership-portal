import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isOpenablePath } from "@/lib/services/app-web-handoff-service";

/**
 * Opening website pages inside the app, signed in.
 *
 *   npx dotenv -e .env.staging.local -- npx vitest run tests/unit/app-web-handoff.test.ts
 */

describe("which pages the app may open", () => {
  it("takes paths on this site, and nothing that leaves it", () => {
    for (const ok of ["/membership/dashboard/cv", "/about", "/alumni/letters?x=1", "/admin/login"]) expect(isOpenablePath(ok), ok).toBe(true);
    for (const bad of ["https://evil.example/x", "//evil.example/x", "/\\evil.example", "about", "", "/app-open?t=x", "/a b", "/x\nSet-Cookie: y", 42, null]) {
      expect(isOpenablePath(bad), String(bad)).toBe(false);
    }
  });
});

const HAS_DB = Boolean(process.env.TEST_DATABASE_URL);
const suite = HAS_DB ? describe : describe.skip;
const RUN_IP = `198.51.100.${Math.floor(Math.random() * 254) + 1}`;

suite("the one-time pass into the website", () => {
  const stamp = randomUUID().slice(0, 8);
  let memberId = "";
  let token = "";
  let db: typeof import("@/lib/db").db;

  const post = (body: unknown, bearer = token) =>
    new NextRequest("https://portal.test/api/v1/app/web-session", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${bearer}`, "x-forwarded-for": RUN_IP },
      body: JSON.stringify(body),
    });
  const open = (url: string) => new NextRequest(url.replace(/^https?:\/\/[^/]+/, "https://portal.test"));

  beforeAll(async () => {
    db = (await import("@/lib/db")).db;
    const { startAppSession } = await import("@/lib/services/mobile-device-service");
    memberId = (
      await db.member.create({
        data: {
          firstName: "Handoff",
          lastName: "Tester",
          email: `test-app-handoff-${stamp}@example.com`,
          phone: "0240000000",
          indexNumber: `TAH${stamp.toUpperCase()}`,
          programme: "B.Ed. Special Education",
          department: "Visually Impaired",
          level: "Level 200",
          campus: "Winneba Main Campus",
          yearOfAdmission: 2024,
          gender: "FEMALE",
          status: "ACTIVE",
          passwordHash: "not-used-in-this-test",
        },
      })
    ).id;
    token = (await startAppSession({ audience: "MEMBER", subjectId: memberId })).accessToken;
  });

  afterAll(async () => {
    await db.appWebHandoff.deleteMany({ where: { subjectId: memberId } });
    await db.mobileDevice.deleteMany({ where: { memberId } });
    await db.member.deleteMany({ where: { id: memberId } });
  });

  it("signs the person into the website once, and sends them to the page", async () => {
    const { POST } = await import("@/app/api/v1/app/web-session/route");
    const { GET } = await import("@/app/app-open/route");

    expect((await POST(post({ path: "https://evil.example" }))).status).toBe(400);
    expect((await POST(post({ path: "/membership/dashboard/cv" }, "not-a-token"))).status).toBe(401);

    const reply = (await (await POST(post({ path: "/membership/dashboard/cv" }))).json()) as { url: string };
    expect(reply.url).toMatch(/\/app-open\?t=[A-Za-z0-9_-]{40,}$/);

    const first = await GET(open(reply.url));
    expect(first.status).toBe(303);
    expect(new URL(first.headers.get("location")!).pathname).toBe("/membership/dashboard/cv");
    const cookie = first.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^member_session=/);
    expect(cookie).not.toMatch(/Max-Age|Expires/i);
    expect(first.headers.get("referrer-policy")).toBe("no-referrer");

    // The same pass a second time: nothing.
    expect((await GET(open(reply.url))).status).toBe(410);
  });

  it("refuses a pass that has expired, or one for an account no longer active", async () => {
    const { createHandoff } = await import("@/lib/services/app-web-handoff-service");
    const { GET } = await import("@/app/app-open/route");

    const old = await createHandoff({ audience: "MEMBER", subjectId: memberId, deviceId: "d", path: "/about", now: new Date(Date.now() - 120_000) });
    expect((await GET(open(`https://portal.test/app-open?t=${old}`))).status).toBe(410);

    const fresh = await createHandoff({ audience: "MEMBER", subjectId: memberId, deviceId: "d", path: "/about" });
    await db.member.update({ where: { id: memberId }, data: { status: "SUSPENDED" } });
    expect((await GET(open(`https://portal.test/app-open?t=${fresh}`))).status).toBe(410);
    await db.member.update({ where: { id: memberId }, data: { status: "ACTIVE" } });

    expect((await GET(open("https://portal.test/app-open?t=made-up-pass-made-up-pass"))).status).toBe(410);
  });
});
