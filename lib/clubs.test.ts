// @ts-expect-error Bun provides this module at test runtime; the app does not
// ship Bun's ambient types to production.
import { describe, expect, test } from "bun:test";
import { countTags } from "./clubs";
import { TAGS } from "./tags";

describe("countTags", () => {
  test("counts known tags and lists the rest as zero", () => {
    const counts = countTags([
      { tags: ["Arts", "Dance"] },
      { tags: ["Arts"] },
    ]);

    expect(counts.get("Arts")).toBe(2);
    expect(counts.get("Dance")).toBe(1);
    expect(counts.get("Comedy")).toBe(0);
    expect(counts.size).toBe(TAGS.length);
  });

  test("ignores tags that are no longer in the taxonomy", () => {
    const counts = countTags([{ tags: ["Retired tag"] }]);

    expect(counts.size).toBe(TAGS.length);
    expect(Array.from(counts.values()).every((count) => count === 0)).toBe(true);
  });
});
