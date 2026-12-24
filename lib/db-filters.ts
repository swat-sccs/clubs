/**
 * Match text exactly except for upper and lower case. Prisma turns
 * `mode: "insensitive"` into ILIKE without escaping, so an unescaped `_` or
 * `%` would match other text: `a_b1@…` would also find `axb1@…`.
 */
export function equalsIgnoringCase(text: string) {
  return {
    equals: text.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  };
}
