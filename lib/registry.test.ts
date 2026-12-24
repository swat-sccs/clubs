// @ts-expect-error Bun provides this module at test runtime; the app does not
// ship Bun's ambient types to production.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

type Call = { url: string; authorization: string | null; body: string };

const realFetch = globalThis.fetch;
let calls: Call[] = [];
let respond: (call: Call) => Response;
let load = 0;

/** A fresh module per test, so the cached service token starts out empty. */
async function registry(): Promise<typeof import("./registry")> {
  return import(`./registry.ts?test=${load++}`);
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const isTokenCall = (call: Call) => call.url.endsWith("/token");
const student = { uid: "tstudent1", name: "Test Student", classYear: "2099" };

beforeEach(() => {
  process.env.REGISTRY_URL = "https://registry.test/";
  process.env.AUTH_KEYCLOAK_ISSUER = "https://auth.test/realms/test";
  process.env.AUTH_KEYCLOAK_ID = "clubs";
  process.env.AUTH_KEYCLOAK_SECRET = "test-secret";
  calls = [];
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const call = {
      url: String(url),
      authorization: new Headers(init.headers).get("authorization"),
      body: String(init.body ?? ""),
    };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("student registry client", () => {
  test("signs in as the clubs service and reuses the token", async () => {
    respond = (call) =>
      isTokenCall(call)
        ? json({ access_token: "t1", expires_in: 300 })
        : json({ students: [student] });
    const { findStudent, searchStudents } = await registry();

    expect(await searchStudents("test")).toEqual([student]);
    expect(await findStudent("tstudent1")).toEqual(student);

    expect(calls.filter(isTokenCall)).toHaveLength(1);
    expect(calls[0].body).toContain("grant_type=client_credentials");
    expect(calls[1].url).toBe(
      "https://registry.test/api/registry/students/search",
    );
    expect(calls[1].authorization).toBe("Bearer t1");
  });

  test("concurrent calls share one token request", async () => {
    respond = (call) =>
      isTokenCall(call)
        ? json({ access_token: "t1", expires_in: 300 })
        : json({ students: [] });
    const { searchStudents } = await registry();

    await Promise.all([searchStudents("aa"), searchStudents("bb")]);

    expect(calls.filter(isTokenCall)).toHaveLength(1);
  });

  test("renews a rejected token once, then gives up", async () => {
    let issued = 0;
    respond = (call) =>
      isTokenCall(call)
        ? json({ access_token: `t${++issued}`, expires_in: 300 })
        : json({}, 401);
    const { searchStudents } = await registry();

    await expect(searchStudents("test")).rejects.toThrow("401");
    expect(issued).toBe(2);
  });

  test("tells a missing role apart from an outage", async () => {
    respond = (call) =>
      isTokenCall(call)
        ? json({ access_token: "t1", expires_in: 300 })
        : json({}, status);
    const { registryErrorMessage, searchStudents } = await registry();

    let status = 403;
    expect(registryErrorMessage(await searchStudents("test").catch((e) => e))).toContain("role");
    status = 503;
    expect(registryErrorMessage(await searchStudents("test").catch((e) => e))).toContain("responding");
  });

  test("an unknown or hidden student resolves to null", async () => {
    respond = (call) =>
      isTokenCall(call)
        ? json({ access_token: "t1", expires_in: 300 })
        : json({ students: [], withheld: ["tstudent1"], notFound: [] });
    const { findStudent } = await registry();

    expect(await findStudent("tstudent1")).toBeNull();
  });

  test("rejects responses that do not have the expected shape", async () => {
    respond = (call) =>
      isTokenCall(call)
        ? json({ access_token: "t1", expires_in: 300 })
        : json({ students: [{ uid: 1 }], total: "many" });
    const { getRegistrySummary, searchStudents } = await registry();

    await expect(searchStudents("test")).rejects.toThrow("invalid");
    await expect(getRegistrySummary()).rejects.toThrow("invalid");
  });
});
