import "server-only";

import type { Session } from "next-auth";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isOseAdminPath } from "@/lib/admin-access";
import { prisma } from "@/lib/db";

export async function requireUser(nextPath: string) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

/**
 * For form actions: sending someone to the sign-in page, as `requireUser`
 * does, would throw away what they typed.
 */
export async function signedOutError() {
  const session = await auth();
  if (session?.user?.id) return null;
  return {
    error:
      "You have been signed out, but your text is still here. Sign in again in another tab, then try again.",
  };
}

export async function requireAdmin(nextPath = "/admin/requests") {
  const session = await requireUser(nextPath);
  if (session.user.isAdmin) return session;
  if (!session.user.isOseAdmin) redirect("/");
  if (!isOseAdminPath(nextPath)) redirect("/admin");
  return session;
}

export async function requireFullAdmin(nextPath = "/admin") {
  const session = await requireUser(nextPath);
  if (!session.user.isAdmin) redirect("/admin");
  return session;
}

/**
 * Full administrators and OSE administrators review submissions, so they may
 * read unpublished club content (hidden clubs, held post images) without
 * being able to edit it.
 */
export function canReviewClubContent(session: Session | null) {
  return Boolean(session?.user?.isAdmin || session?.user?.isOseAdmin);
}

export async function canEditClub(
  clubId: string,
  session: Session | null = null,
) {
  session ??= await auth();
  if (!session?.user?.id) return false;
  if (session.user.isAdmin) return true;
  const editor = await prisma.clubEditor.findUnique({
    where: { clubId_userId: { clubId, userId: session.user.id } },
    select: { id: true },
  });
  return Boolean(editor);
}

export async function requireClubEditor(
  clubId: string,
  slug: string,
  nextPath = `/clubs/${slug}/edit`,
) {
  const session = await requireUser(nextPath);
  if (!(await canEditClub(clubId, session))) redirect(`/clubs/${slug}`);
  return session;
}
