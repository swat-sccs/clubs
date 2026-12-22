// @ts-expect-error Bun provides this module at test runtime; the app does not
// ship Bun's ambient types to production.
import { describe, expect, test } from "bun:test";
import {
  normalizeUsername,
  studentEmail,
  studentUid,
  userIdentityKey,
} from "./user-identity";

describe("user identity", () => {
  test("normalizes SCCS usernames into stable namespaced keys", () => {
    expect(normalizeUsername("  DCRepublic ")).toBe("dcrepublic");
    expect(userIdentityKey("  DCRepublic ", "changing-subject-id")).toBe(
      "username:dcrepublic",
    );
  });

  test("falls back to the provider subject when no username is available", () => {
    expect(userIdentityKey(undefined, " keycloak-subject ")).toBe(
      "keycloak-subject",
    );
  });

  test("returns an empty key when neither identity claim is usable", () => {
    expect(userIdentityKey("   ", undefined)).toBe("");
  });
});

describe("student uid", () => {
  test("comes from the account's Swarthmore address", () => {
    expect(studentUid(" JDoe1@Swarthmore.edu ")).toBe("jdoe1");
    expect(studentEmail("JDoe1")).toBe("jdoe1@swarthmore.edu");
  });

  test("is not taken from any other domain or a malformed address", () => {
    for (const email of [
      "jdoe1@example.com",
      "jdoe1@swarthmore.edu.example.com",
      "jdoe1@sccs.swarthmore.edu",
      "a@b@swarthmore.edu",
      "@swarthmore.edu",
      "",
      null,
      undefined,
    ]) {
      expect(studentUid(email)).toBeNull();
    }
  });
});
