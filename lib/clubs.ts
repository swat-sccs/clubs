import { TAGS, type Tag } from "./tags";

export const CLUB_SIZES = [
  "less than 10 members",
  "less than 20 members",
  "20 to 50 members",
  "50 to 100 members",
  "more than 100",
] as const;

export type ClubSize = (typeof CLUB_SIZES)[number];

export type Club = {
  id: string;
  slug: string;
  name: string;
  description: string;
  tags: Tag[];
  size: ClubSize;
  instagram: string | null;
  email: string | null;
  website: string | null;
  meetingInfo: string | null;
  hasLogo: boolean;
};

/** Shape of the original seed JSON (no slug or contact fields). */
export type SeedClub = Omit<
  Club,
  | "id"
  | "slug"
  | "instagram"
  | "email"
  | "website"
  | "meetingInfo"
  | "hasLogo"
>;

// Clubs now live in Postgres (see lib/data.ts), so nothing here can be
// precomputed at module load. Everything below is a pure function of a club
// list; callers memoize per data fetch.

export type ClubStats = {
  tagCounts: ReadonlyMap<Tag, number>;
  sizeCounts: ReadonlyMap<ClubSize, number>;
};

/** Clubs per known tag; tags outside the taxonomy are ignored. */
export function countTags(
  clubs: readonly { tags: readonly string[] }[],
): Map<Tag, number> {
  const counts = new Map<Tag, number>(TAGS.map((tag) => [tag, 0]));
  for (const { tags } of clubs) {
    for (const tag of tags) {
      const count = counts.get(tag as Tag);
      if (count !== undefined) counts.set(tag as Tag, count + 1);
    }
  }
  return counts;
}

export function buildClubStats(clubs: readonly Club[]): ClubStats {
  const sizeCounts = new Map<ClubSize, number>(
    CLUB_SIZES.map((size) => [size, 0])
  );

  for (const club of clubs) {
    sizeCounts.set(club.size, (sizeCounts.get(club.size) ?? 0) + 1);
  }

  return {
    tagCounts: countTags(clubs),
    sizeCounts,
  };
}

export type ClubSearchEntry = {
  club: Club;
  /**
   * Name, description, and tags lowercased once, newline-joined so a query
   * can never match across field boundaries.
   */
  searchText: string;
  tagSet: ReadonlySet<Tag>;
};

function toSearchEntry(club: Club): ClubSearchEntry {
  return {
    club,
    searchText: [
      club.name,
      club.description,
      club.meetingInfo,
      ...club.tags,
    ]
      .filter((part): part is string => Boolean(part))
      .join("\n")
      .toLowerCase(),
    tagSet: new Set(club.tags),
  };
}

export function buildSearchIndex(clubs: readonly Club[]): ClubSearchEntry[] {
  return clubs.map(toSearchEntry);
}

const nameCollator = new Intl.Collator();

/** Same entries pre-sorted by club name so ordered views only pay for a
 *  filter, never a sort. */
export function sortSearchIndexByName(
  index: readonly ClubSearchEntry[]
): ClubSearchEntry[] {
  return [...index].sort((a, b) =>
    nameCollator.compare(a.club.name, b.club.name)
  );
}
