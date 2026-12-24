import { auth } from "@/lib/auth";
import { canReviewClubContent } from "@/lib/authorization";
import {
  assertRateLimit,
  RateLimitError,
  requestRateLimitIdentifier,
} from "@/lib/rate-limit";
import {
  registryEnabled,
  registryErrorMessage,
  searchStudents,
  type RegistryStudent,
} from "@/lib/registry";

const respond = (students: RegistryStudent[], error: string | null = null) =>
  Response.json({ students, error }, { headers: { "Cache-Control": "no-store" } });

/**
 * Student search for the access form. A route instead of a server action,
 * because Next.js runs a page's actions one at a time: a slow registry would
 * hold up every other change on the page. POST keeps names out of access logs.
 */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  // The administrators who can open /admin/assignments.
  if (!canReviewClubContent(session)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { query?: unknown } | null;
  const term = typeof body?.query === "string" ? body.query.trim().slice(0, 100) : "";
  if (term.length < 2 || !registryEnabled()) return respond([]);
  try {
    await assertRateLimit({
      action: "registry-search",
      identifier: await requestRateLimitIdentifier(session.user.id),
      limit: 60,
      windowMs: 60_000,
    });
    return respond(await searchStudents(term, { signal: request.signal }));
  } catch (error) {
    if (request.signal.aborted) return respond([]);
    if (error instanceof RateLimitError) {
      return respond([], "Too many searches. Wait a minute.");
    }
    console.error("Student registry search failed", error);
    return respond([], registryErrorMessage(error));
  }
}
