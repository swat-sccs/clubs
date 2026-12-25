// @ts-expect-error Bun provides this module at test runtime; the app does not
// ship Bun's ambient types to production.
import { describe, expect, test } from "bun:test";
import { hasOversizedImage, IMAGE_MAX_BYTES } from "./image-limits";

function formWith(size: number) {
  const formData = new FormData();
  formData.set("image", new File([new Uint8Array(size)], "photo.jpg"));
  return formData;
}

describe("hasOversizedImage", () => {
  test("allows an image exactly at the limit", () => {
    expect(hasOversizedImage(formWith(IMAGE_MAX_BYTES), "image")).toBe(false);
  });

  test("catches an image over the limit", () => {
    expect(hasOversizedImage(formWith(IMAGE_MAX_BYTES + 1), "image")).toBe(true);
  });

  test("ignores a form without an image", () => {
    expect(hasOversizedImage(new FormData(), "image")).toBe(false);
  });
});
