// @ts-expect-error Bun provides this module at test runtime; the app does not
// ship Bun's ambient types to production.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { grantStudentAccess, redeemAccessInvites } from "./club-access";
import { prisma } from "./db";

// Runs against the migrated Postgres that CI provides. Without a reachable
// database the suite is skipped so `bun test` still works on a bare checkout.
const databaseReady = await prisma.$queryRaw`SELECT 1 FROM "ClubAccessInvite" LIMIT 1`
  .then(() => true)
  .catch(() => false);

const actor = { id: "username:test-admin", name: "Test Admin", email: null };
const student = { uid: "Registry-Access-Test1", name: "Test Student", classYear: "2099" };
const account = {
  id: "username:registry-access-test",
  username: "registry-access-test",
  name: "Test Student",
  email: "registry-access-test1@swarthmore.edu",
};
const clubName = "Registry Access Test Club";

describe.skipIf(!databaseReady)("student access to clubs", () => {
  let clubId = "";

  async function reset() {
    await prisma.clubAuditLog.deleteMany({ where: { clubName } });
    await prisma.club.deleteMany({ where: { name: clubName } });
    await prisma.appUser.deleteMany({ where: { id: account.id } });
  }

  const editors = () =>
    prisma.clubEditor.findMany({
      where: { clubId },
      select: { userId: true, role: true },
    });
  const invites = () => prisma.clubAccessInvite.count({ where: { clubId } });
  const audit = async () =>
    (
      await prisma.clubAuditLog.findMany({
        where: { clubId },
        orderBy: { createdAt: "asc" },
        select: { action: true },
      })
    ).map(({ action }) => action);

  beforeAll(reset);
  afterAll(reset);
  beforeEach(async () => {
    await reset();
    const club = await prisma.club.create({
      data: {
        slug: "registry-access-test-club",
        name: clubName,
        description: "Created by a test.",
        tags: [],
        size: "less than 10 members",
      },
    });
    clubId = club.id;
  });

  test("a student who has signed in gets access immediately", async () => {
    await prisma.appUser.create({ data: account });

    const first = await grantStudentAccess({ clubId, student, role: "OWNER", actor });
    const again = await grantStudentAccess({ clubId, student, role: "OWNER", actor });

    expect([first.status, again.status]).toEqual(["granted", "exists"]);
    expect(await editors()).toEqual([{ userId: account.id, role: "OWNER" }]);
    expect(await audit()).toEqual(["ACCESS_GRANTED"]);
  });

  test("an underscore in a uid does not match another student's address", async () => {
    await prisma.appUser.create({ data: account });

    const result = await grantStudentAccess({
      clubId,
      student: { ...student, uid: "registry_access-test1" },
      role: "OWNER",
      actor,
    });

    expect(result.status).toBe("invited");
    expect(await editors()).toEqual([]);
  });

  test("anyone else is invited and gets access at their first sign-in", async () => {
    const result = await grantStudentAccess({ clubId, student, role: "EDITOR", actor });
    expect(result.status).toBe("invited");
    expect(await editors()).toEqual([]);

    await redeemAccessInvites(account);
    await redeemAccessInvites(account);

    expect(await editors()).toEqual([{ userId: account.id, role: "EDITOR" }]);
    expect(await invites()).toBe(0);
    expect(await audit()).toEqual(["ACCESS_INVITED", "ACCESS_GRANTED"]);
  });

  test("only the invited Swarthmore address redeems an invite", async () => {
    await grantStudentAccess({ clubId, student, role: "EDITOR", actor });

    for (const email of ["registry-access-test1@example.com", "registry-access-test2@swarthmore.edu", null]) {
      await redeemAccessInvites({ ...account, email });
    }

    expect(await editors()).toEqual([]);
    expect(await invites()).toBe(1);
  });

  test("parallel sign-ins redeem an invite once", async () => {
    await grantStudentAccess({ clubId, student, role: "EDITOR", actor });

    await Promise.all(
      Array.from({ length: 5 }, () => redeemAccessInvites(account)),
    );

    expect(await editors()).toHaveLength(1);
    expect(await audit()).toEqual(["ACCESS_INVITED", "ACCESS_GRANTED"]);
  });

  test("redeeming keeps a role the student already has", async () => {
    await grantStudentAccess({ clubId, student, role: "EDITOR", actor });
    await prisma.clubEditor.create({
      data: { clubId, userId: account.id, role: "OWNER" },
    });

    await redeemAccessInvites(account);

    expect(await editors()).toEqual([{ userId: account.id, role: "OWNER" }]);
    expect(await invites()).toBe(0);
  });
});
