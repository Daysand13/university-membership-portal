import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Forgotten passwords in the app: a code by email, the new password set in
 * the app. Against staging, with email delivery replaced so the code can
 * be read here and nothing is sent.
 *
 *   npx dotenv -e .env.staging.local -- npx vitest run tests/unit/app-password-reset.test.ts
 */

const sent = vi.hoisted(() => [] as { to: string; subject: string; html: string; template: string }[]);
vi.mock("@/lib/email/client", async (original) => ({
  ...(await original<typeof import("@/lib/email/client")>()),
  sendEmail: vi.fn(async (params: { to: string; subject: string; html: string; template: string }) => {
    sent.push(params);
    return { delivered: true };
  }),
}));

const HAS_DB = Boolean(process.env.TEST_DATABASE_URL);
const suite = HAS_DB ? describe : describe.skip;
const RUN_IP = `198.51.100.${Math.floor(Math.random() * 254) + 1}`;

function post(path: string, body: unknown) {
  return new NextRequest(`https://portal.test/api/v1/app${path}`, {
    method: "POST",
    headers: { "x-forwarded-for": RUN_IP, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const read = async (response: Response) => ({ status: response.status, body: (await response.json()) as Record<string, unknown> });
const codeIn = (html: string) => html.match(/>(\d{3}) (\d{3})</)!.slice(1, 3).join("");

suite("forgotten passwords, set in the app", () => {
  const stamp = randomUUID().slice(0, 8);
  const email = `test-app-reset-${stamp}@example.com`;
  const ids = { member: "", alumni: "", patron: "" };
  let db: typeof import("@/lib/db").db;

  beforeAll(async () => {
    db = (await import("@/lib/db")).db;
    ids.member = (
      await db.member.create({
        data: {
          firstName: "Ama",
          lastName: "Reset",
          email,
          phone: "0240000000",
          indexNumber: `TAR${stamp.toUpperCase()}`,
          programme: "B.Ed. Special Education",
          department: "Hearing Impaired",
          level: "Level 200",
          campus: "Winneba Main Campus",
          yearOfAdmission: 2024,
          gender: "FEMALE",
          status: "ACTIVE",
          passwordHash: "old-hash",
          mustChangePassword: true,
        },
      })
    ).id;
    ids.alumni = (
      await db.alumniProfile.create({
        data: { fullName: "Ama Reset", email, phone: "0240000000", passwordHash: "old-hash", graduationYear: 2019, programme: "B.Ed. Special Education", status: "ACTIVE" },
      })
    ).id;
    ids.patron = (
      await db.patronProfile.create({
        data: { fullName: "Ama Reset", email, phone: "0240000000", occupation: "Teacher", passwordHash: "old-hash", status: "APPROVED" },
      })
    ).id;
  });

  afterAll(async () => {
    await db.appPasswordResetCode.deleteMany({ where: { email: { in: [email, `nobody-${stamp}@example.com`] } } });
    await db.passwordResetToken.deleteMany({ where: { memberId: ids.member } });
    if (ids.patron) await db.patronProfile.deleteMany({ where: { id: ids.patron } });
    if (ids.alumni) await db.alumniProfile.deleteMany({ where: { id: ids.alumni } });
    if (ids.member) await db.member.deleteMany({ where: { id: ids.member } });
  });

  it("answers the same for an address with no account, and emails nothing", async () => {
    const { POST } = await import("@/app/api/v1/app/auth/forgot/route");
    const before = sent.length;
    const nobody = await read(await POST(post("/auth/forgot", { email: `nobody-${stamp}@example.com`, via: "code" })));
    const somebody = await read(await POST(post("/auth/forgot", { email: email.toUpperCase(), via: "code" })));
    expect(nobody.status).toBe(200);
    expect(nobody.body.message).toBe(somebody.body.message);
    expect(sent.length).toBe(before + 1);
    expect(sent.at(-1)!.to).toBe(email);
    expect(sent.at(-1)!.html).toContain("Student Portal account, Alumni Portal account and Patrons&#39; Portal account");
  });

  it("only takes the newest code, and allows five tries", async () => {
    const { POST: forgot } = await import("@/app/api/v1/app/auth/forgot/route");
    const { POST: reset } = await import("@/app/api/v1/app/auth/reset/route");
    const first = codeIn(sent.at(-1)!.html);
    await forgot(post("/auth/forgot", { email, via: "code" }));
    const newest = codeIn(sent.at(-1)!.html);
    const password = { newPassword: "Braille-and-Sign-2027", confirmNewPassword: "Braille-and-Sign-2027" };

    // An earlier code is just a wrong code now, and counts as a try.
    let used = 0;
    if (first !== newest) {
      const stale = await read(await reset(post("/auth/reset", { email, code: first, ...password })));
      expect(stale.status).toBe(422);
      expect((stale.body.fieldErrors as Record<string, string[]>).code[0]).toMatch(/4 tries left/);
      used = 1;
    }
    const wrong = [first, newest].includes("000000") ? ([first, newest].includes("111111") ? "222222" : "111111") : "000000";
    for (let i = used; i < 5; i++) {
      const reply = await read(await reset(post("/auth/reset", { email, code: wrong, ...password })));
      expect(reply.status).toBe(422);
      expect((reply.body.fieldErrors as Record<string, string[]>).code[0]).toMatch(i < 4 ? /isn't right/ : /can't be tried again/);
    }
    const tooLate = await read(await reset(post("/auth/reset", { email, code: newest, ...password })));
    expect(tooLate.status).toBe(422);
    expect((tooLate.body.fieldErrors as Record<string, string[]>).code[0]).toMatch(/too many wrong tries/);
    expect((await db.member.findUniqueOrThrow({ where: { id: ids.member } })).passwordHash).toBe("old-hash");
  });

  it("checks the new password before the code", async () => {
    const { POST: reset } = await import("@/app/api/v1/app/auth/reset/route");
    const weak = await read(await reset(post("/auth/reset", { email, code: "123456", newPassword: "short", confirmNewPassword: "short" })));
    expect(weak.status).toBe(422);
    expect((weak.body.fieldErrors as Record<string, string[]>).newPassword).toBeTruthy();
    const mismatch = await read(await reset(post("/auth/reset", { email, code: "123456", newPassword: "Braille-and-Sign-2027", confirmNewPassword: "Braille-and-Sign-2028" })));
    expect((mismatch.body.fieldErrors as Record<string, string[]>).confirmNewPassword).toBeTruthy();
  });

  it("sets the new password on every account on the address, once, and the app can sign in with it", async () => {
    const { POST: forgot } = await import("@/app/api/v1/app/auth/forgot/route");
    const { POST: reset } = await import("@/app/api/v1/app/auth/reset/route");
    const { verifyPassword } = await import("@/lib/auth/password");
    await db.passwordResetToken.create({ data: { tokenHash: `test-${stamp}`, memberId: ids.member, expiresAt: new Date(Date.now() + 600_000) } });
    await forgot(post("/auth/forgot", { email, via: "code" }));
    const code = codeIn(sent.at(-1)!.html);
    const password = { newPassword: "Braille-and-Sign-2027", confirmNewPassword: "Braille-and-Sign-2027" };

    const done = await read(await reset(post("/auth/reset", { email, code: `${code.slice(0, 3)} ${code.slice(3)}`, ...password })));
    expect(done.status).toBe(200);
    expect(done.body.portals).toHaveLength(3);

    const [member, alumni, patron] = await Promise.all([
      db.member.findUniqueOrThrow({ where: { id: ids.member } }),
      db.alumniProfile.findUniqueOrThrow({ where: { id: ids.alumni } }),
      db.patronProfile.findUniqueOrThrow({ where: { id: ids.patron } }),
    ]);
    for (const hash of [member.passwordHash, alumni.passwordHash, patron.passwordHash]) {
      expect(await verifyPassword("Braille-and-Sign-2027", hash!)).toBe(true);
    }
    expect(member.mustChangePassword).toBe(false);
    expect((await db.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: `test-${stamp}` } })).usedAt).not.toBeNull();

    const again = await read(await reset(post("/auth/reset", { email, code, ...password })));
    expect(again.status).toBe(422);
    expect(sent.filter((m) => m.template.endsWith("password-changed")).length).toBeGreaterThanOrEqual(3);
  });
});
