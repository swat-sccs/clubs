// @ts-expect-error Bun provides this module at test runtime; the app does not
// ship Bun's ambient types to production.
import { describe, expect, test } from "bun:test";
import { isLikelyWebsite } from "./contact";

describe("club website", () => {
  test("accepts links with or without https://", () => {
    for (const value of [
      "https://example.com",
      "http://example.com/club?page=1#top",
      "example.edu",
      "www.example.org/~club/",
      "sites.google.com/view/our-club",
      "HTTPS://Example.com",
    ]) {
      expect(isLikelyWebsite(value)).toBe(true);
    }
  });

  test("refuses text that cannot be a link", () => {
    for (const value of [
      "n/a",
      "none",
      "https://",
      "our site",
      "example.com and example.org",
      "javascript:alert(1)",
      "mailto:club",
      ".",
    ]) {
      expect(isLikelyWebsite(value)).toBe(false);
    }
  });
});
