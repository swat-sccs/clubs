"use server";

import { ClubAccessRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/authorization";
import { grantStudentAccess } from "@/lib/club-access";
import { prisma } from "@/lib/db";
import {
  assertRateLimit,
  RateLimitError,
  requestRateLimitIdentifier,
} from "@/lib/rate-limit";
import {
  findStudent,
  registryEnabled,
  searchStudents,
  type RegistryStudent,
} from "@/lib/registry";

export type AccessActionState = {
  error: string | null;
  message: string | null;
};

function value(formData: FormData, key: string) {
  const result = String(formData.get(key) ?? "");
  return result.length > 0 && result.length <= 64 ? result : null;
}

function actorLabel(session: Awaited<ReturnType<typeof requireAdmin>>) {
  return session.user.name ?? session.user.email;
}

function userLabel(editor: {
  name: string | null;
  email: string | null;
}) {
  return editor.name ?? editor.email ?? "Unknown SCCS user";
}

function refreshAccessPages(slug: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/assignments");
  revalidatePath("/admin/activity");
  revalidatePath("/my-clubs");
  revalidatePath(`/clubs/${slug}`);
}

function refreshVisibilityPages(slug: string) {
  refreshAccessPages(slug);
  revalidatePath("/");
  revalidatePath("/clubs");
  revalidatePath("/match");
}

export async function updateClubVisibility(
  _previous: AccessActionState,
  formData: FormData,
): Promise<AccessActionState> {
  const session = await requireAdmin("/admin/assignments");
  const clubId = value(formData, "clubId");
  const requestedVisibility = String(formData.get("visibility") ?? "");
  if (
    !clubId ||
    (requestedVisibility !== "public" && requestedVisibility !== "hidden")
  ) {
    return { error: "Invalid visibility update.", message: null };
  }

  const makePublic = requestedVisibility === "public";
  const result = await prisma.$transaction(async (tx) => {
    const club = await tx.club.findUnique({
      where: { id: clubId },
      select: {
        id: true,
        name: true,
        slug: true,
        visibilityOverride: true,
      },
    });
    if (!club) return null;

    if (club.visibilityOverride === makePublic) {
      return { slug: club.slug, name: club.name, changed: false };
    }

    await tx.club.update({
      where: { id: club.id },
      data: { visibilityOverride: makePublic },
    });
    await tx.clubAuditLog.create({
      data: {
        clubId: club.id,
        clubName: club.name,
        action: makePublic ? "CLUB_PUBLISHED" : "CLUB_HIDDEN",
        actorId: session.user.id,
        actor: actorLabel(session),
        actorEmail: session.user.email,
        summary: makePublic
          ? "Published the club in the public directory."
          : "Hidden the club from the public directory.",
      },
    });
    return { slug: club.slug, name: club.name, changed: true };
  });

  if (!result) return { error: "That club no longer exists.", message: null };
  refreshVisibilityPages(result.slug);
  return {
    error: null,
    message: result.changed
      ? `${result.name} is now ${makePublic ? "public" : "hidden"}.`
      : `${result.name} is already ${makePublic ? "public" : "hidden"}.`,
  };
}

export async function updateClubAccess(
  _previous: AccessActionState,
  formData: FormData,
): Promise<AccessActionState> {
  const session = await requireAdmin("/admin/assignments");
  const assignmentId = value(formData, "assignmentId");
  const requestedRole = String(formData.get("role") ?? "");
  if (
    !assignmentId ||
    (requestedRole !== ClubAccessRole.OWNER &&
      requestedRole !== ClubAccessRole.EDITOR)
  ) {
    return { error: "Invalid access update.", message: null };
  }

  const result = await prisma.$transaction(async (tx) => {
    const assignment = await tx.clubEditor.findUnique({
      where: { id: assignmentId },
      include: { club: { select: { id: true, name: true, slug: true } } },
    });
    if (!assignment) return null;
    const role = requestedRole as ClubAccessRole;
    if (assignment.role === role) {
      return { slug: assignment.club.slug, changed: false, label: userLabel(assignment) };
    }

    await tx.clubEditor.update({
      where: { id: assignment.id },
      data: { role },
    });
    const label = userLabel(assignment);
    const promoted = role === ClubAccessRole.OWNER;
    await tx.clubAuditLog.create({
      data: {
        clubId: assignment.club.id,
        clubName: assignment.club.name,
        action: promoted ? "ACCESS_PROMOTED" : "ACCESS_DEMOTED",
        actorId: session.user.id,
        actor: actorLabel(session),
        actorEmail: session.user.email,
        summary: promoted
          ? `Promoted ${label} from Editor to Owner.`
          : `Changed ${label} from Owner to Editor.`,
      },
    });
    return { slug: assignment.club.slug, changed: true, label };
  });

  if (!result) return { error: "That assignment no longer exists.", message: null };
  refreshAccessPages(result.slug);
  return {
    error: null,
    message: result.changed
      ? `${result.label}'s role was updated.`
      : `${result.label} already has that role.`,
  };
}

export async function revokeClubAccess(
  _previous: AccessActionState,
  formData: FormData,
): Promise<AccessActionState> {
  const session = await requireAdmin("/admin/assignments");
  const assignmentId = value(formData, "assignmentId");
  if (!assignmentId) {
    return { error: "Invalid access revocation.", message: null };
  }

  const result = await prisma.$transaction(async (tx) => {
    const assignment = await tx.clubEditor.findUnique({
      where: { id: assignmentId },
      include: { club: { select: { id: true, name: true, slug: true } } },
    });
    if (!assignment) return null;

    await tx.clubEditor.delete({ where: { id: assignment.id } });
    const label = userLabel(assignment);
    await tx.clubAuditLog.create({
      data: {
        clubId: assignment.club.id,
        clubName: assignment.club.name,
        action: "ACCESS_REVOKED",
        actorId: session.user.id,
        actor: actorLabel(session),
        actorEmail: session.user.email,
        summary: `Revoked ${assignment.role.toLowerCase()} access from ${label}.`,
      },
    });
    return { slug: assignment.club.slug, label };
  });

  if (!result) return { error: "That assignment no longer exists.", message: null };
  refreshAccessPages(result.slug);
  return { error: null, message: `${result.label}'s access was revoked.` };
}

export type StudentSearchState = {
  students: RegistryStudent[];
  error: string | null;
};

const REGISTRY_DOWN =
  "The student registry isn't responding. Try again in a moment.";

export async function searchRegistryStudents(
  query: string,
): Promise<StudentSearchState> {
  const session = await requireAdmin("/admin/assignments");
  const term = typeof query === "string" ? query.trim().slice(0, 100) : "";
  if (term.length < 2 || !registryEnabled()) return { students: [], error: null };
  try {
    await assertRateLimit({
      action: "registry-search",
      identifier: await requestRateLimitIdentifier(session.user.id),
      limit: 60,
      windowMs: 60_000,
    });
    return { students: await searchStudents(term), error: null };
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { students: [], error: "Too many searches. Wait a minute." };
    }
    console.error("Student registry search failed", error);
    return { students: [], error: REGISTRY_DOWN };
  }
}

export async function grantClubAccess(
  _previous: AccessActionState,
  formData: FormData,
): Promise<AccessActionState> {
  const session = await requireAdmin("/admin/assignments");
  const clubId = value(formData, "clubId");
  const uid = value(formData, "studentUid");
  const role = String(formData.get("role") ?? "");
  if (
    !clubId ||
    !uid ||
    (role !== ClubAccessRole.OWNER && role !== ClubAccessRole.EDITOR)
  ) {
    return { error: "Pick a student from the list first.", message: null };
  }

  // The name and enrollment come from the registry, never from the form.
  let student: RegistryStudent | null;
  try {
    student = await findStudent(uid);
  } catch (error) {
    console.error("Student registry lookup failed", error);
    return { error: REGISTRY_DOWN, message: null };
  }
  if (!student) {
    return { error: "That student is not in the registry.", message: null };
  }

  const result = await grantStudentAccess({
    clubId,
    student,
    role,
    actor: {
      id: session.user.id,
      name: session.user.name ?? null,
      email: session.user.email ?? null,
    },
  });
  if (result.status === "missing-club") {
    return { error: "That club no longer exists.", message: null };
  }
  refreshVisibilityPages(result.slug);
  return {
    error: null,
    message: {
      granted: `${student.name} now has access.`,
      invited: `${student.name} will get access when they first sign in.`,
      exists: `${student.name} already has access or an invite.`,
    }[result.status],
  };
}

export async function revokeClubInvite(
  _previous: AccessActionState,
  formData: FormData,
): Promise<AccessActionState> {
  const session = await requireAdmin("/admin/assignments");
  const inviteId = value(formData, "inviteId");
  if (!inviteId) return { error: "Invalid invite.", message: null };

  const result = await prisma.$transaction(async (tx) => {
    const invite = await tx.clubAccessInvite.findUnique({
      where: { id: inviteId },
      include: { club: { select: { name: true, slug: true } } },
    });
    if (!invite) return null;
    const removed = await tx.clubAccessInvite.deleteMany({
      where: { id: invite.id },
    });
    if (removed.count === 0) return null;
    await tx.clubAuditLog.create({
      data: {
        clubId: invite.clubId,
        clubName: invite.club.name,
        action: "INVITE_REVOKED",
        actorId: session.user.id,
        actor: actorLabel(session),
        actorEmail: session.user.email,
        summary: `Withdrew the ${invite.role.toLowerCase()} invite for ${invite.name}.`,
      },
    });
    return { slug: invite.club.slug, name: invite.name };
  });

  if (!result) {
    return { error: "That invite was already used or withdrawn.", message: null };
  }
  refreshAccessPages(result.slug);
  return { error: null, message: `${result.name}'s invite was withdrawn.` };
}
