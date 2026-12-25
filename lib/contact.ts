export function instagramHref(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const handle = trimmed.replace(/^@/, "");
  return `https://www.instagram.com/${encodeURIComponent(handle)}`;
}

export function websiteHref(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** Whether the text can work as a link, so "n/a" does not become https://n/a. */
export function isLikelyWebsite(value: string): boolean {
  const href = websiteHref(value);
  return (
    !/\s/.test(value.trim()) &&
    URL.canParse(href) &&
    /[^.]\.[^.]/.test(new URL(href).hostname)
  );
}

export function isLikelyEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
