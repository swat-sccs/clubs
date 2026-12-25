# Swat Clubs

The Swarthmore club directory: every club, team, publication, and society on
campus, searchable and filterable. The Activities Fair, open all year.

Built and run by [SCCS](https://sccs.swarthmore.edu). Live at
[clubs.sccs.swarthmore.edu](https://clubs.sccs.swarthmore.edu).

## What it does

- Signed-in SCCS users can browse and search all ~130 student organizations,
  filter by tag and size, and follow the clubs they like. Follows are stored
  with the account and power the "Following" feed filter.
- Anyone with an SCCS account can request a club at `/clubs/new` or claim an
  existing club page. SCCS administrators review both kinds of requests before
  a club is published or edit access is granted.
- Club owners and editors can publish event posts with optional photos to
  `/feed`. Anyone can RSVP once per browser, with the count stored in Postgres.
- NSFWJS and an English profanity matcher check new and edited posts. Flagged
  content stays private until an administrator approves or denies it.
- Two administrator roles: full Admins (the `KEYCLOAK_ADMIN_GROUP` Keycloak
  group, or an app grant from Admin → Users) and OSE Admins, who can work the
  review queue, club assignments and visibility, and view users, but cannot
  change admin roles or see the audit log.
- Administrators can look up any current student and give them access to a
  club, even before that student has ever signed in. The admin overview shows
  how many current students there are in each class year.
- `/match` takes a free-text description of what you're into and ranks clubs
  by cosine similarity between your text and each club's profile, embedded
  with `gte-modernbert-base` on SCCS's TEI server.

## Stack

Next.js 16 (App Router), React 19, Tailwind 4, Auth.js with Keycloak,
Prisma on Postgres 16, with SeaweedFS for club logos and feed photos. Club matching is a small Go service (`matcher/`) that
caches club embeddings in Postgres and ranks by cosine similarity. Bun for
package management. Runs with Docker Compose.

The club table is seeded once from `lib/clubs.json` on first boot against an
empty database, then the database is the source of truth. Deploys never
re-seed over user submissions.

## Student registry

Current students come from [Cygnet](https://github.com/swat-sccs/cygnet), which
reads the college's records. Clubs asks Cygnet when an administrator searches
and keeps no copy of the student list. Only a student who is given access is
stored: their name, uid and role, next to the club.

Someone who has signed in before gets access right away. Anyone else gets an
invite, which turns into access the first time they sign in with the matching
`@swarthmore.edu` address. SCCS usernames are chosen by students and often
differ from the college one, so the address is what connects the two.

To turn it on:

1. In Keycloak, make sure that people cannot change their own email address: it
   decides who receives an invite. The address must come from the SCCS directory
   and be read-only for users.
2. On the clubs client, enable "Service accounts roles".
3. Assign that service account the `registry-reader` role of Cygnet's client
   (Cygnet's README covers creating it).

`compose.yml` points `REGISTRY_URL` at Cygnet. Set it to an empty value and redeploy to turn the
registry off: the form and the head count then do not appear and everything else works as before.

## Development

You need Docker. The development compose stack runs both the frontend and
database.

```bash
docker compose -f docker-compose.dev.yml up --build
```

That gives you the full site at [localhost:3000](http://localhost:3000), with
hot reload enabled. The frontend automatically applies migrations and connects
to the compose database. Logging in locally requires access to the SCCS
Keycloak client (ask on the SCCS Slack). The club directory, feed and matcher
all require sign-in; the landing page and individual post pages do not.

Before opening a PR, `bun run check` (Prisma validation, lint, typecheck, unit
tests and matcher tests) and `bun run build` should both pass. CI runs the same
steps plus `bun audit --audit-level=critical`.

### Changing the schema

Edit `prisma/schema.prisma`, then generate a migration and the client:

```bash
bunx prisma migrate dev --name what-you-changed
```

Migrations run automatically on deploy.

## Repo tour

| Path                  | What's there                                                                   |
| --------------------- | ------------------------------------------------------------------------------ |
| `app/`                | Public club routes plus creation, claim, edit, “My clubs,” and admin workflows |
| `matcher/`            | Go service: embeds clubs via TEI, serves cosine-ranked matches                 |
| `components/`         | UI, including the filter rail (`Navbar`) and `ClubsExplorer`                   |
| `lib/clubs.ts`        | Club types, profile constants, search index builders                           |
| `lib/data.ts`         | Database reads                                                                 |
| `lib/registry.ts`     | Client for Cygnet's student registry                                           |
| `lib/club-access.ts`  | Granting students access to clubs, and redeeming invites                       |
| `app/admin/requests/` | Admin review queue and moderation actions                                      |
| `prisma/`             | Schema and migrations                                                          |
| `lib/clubs.json`      | The original scraped directory, now just seed data                             |
