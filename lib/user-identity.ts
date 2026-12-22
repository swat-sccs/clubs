const USERNAME_PREFIX = "username:";

export function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

/**
 * The lowercase Swarthmore uid behind an SCCS account, or null. Students pick
 * their own SCCS usernames, so the account's swarthmore.edu address is what
 * links it to a student record. The same local part at another domain is
 * somebody else.
 */
export function studentUid(email: unknown): string | null {
  if (typeof email !== "string") return null;
  return (
    /^([a-z0-9][a-z0-9._-]{0,63})@swarthmore\.edu$/.exec(
      email.trim().toLowerCase(),
    )?.[1] ?? null
  );
}

export function studentEmail(uid: string) {
  return `${uid.toLowerCase()}@swarthmore.edu`;
}

export function userIdentityKey(
  preferredUsername: unknown,
  fallbackSubject: unknown,
) {
  if (typeof preferredUsername === "string") {
    const username = normalizeUsername(preferredUsername);
    if (username) return `${USERNAME_PREFIX}${username}`;
  }

  return typeof fallbackSubject === "string" ? fallbackSubject.trim() : "";
}
