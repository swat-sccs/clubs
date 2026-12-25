/** Largest image a club can upload. Checked in the browser and on the server. */
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export const IMAGE_TOO_BIG = "Images must be 8 MB or smaller.";

/**
 * Whether a form carries an image over the limit. Next.js answers very large
 * requests with an error page, so forms check this before they are sent.
 */
export function hasOversizedImage(formData: FormData, field: string) {
  const image = formData.get(field);
  return image instanceof File && image.size > IMAGE_MAX_BYTES;
}
