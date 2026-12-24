import { ClubAccessRole, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { equalsIgnoringCase } from "@/lib/db-filters";
import type { RegistryStudent } from "@/lib/registry";
import { studentEmail, studentUid } from "@/lib/user-identity";

const roleLabel = (role: ClubAccessRole) =>
  role === ClubAccessRole.OWNER ? "Owner" : "Editor";

export type GrantResult =
  | { status: "granted" | "invited"; slug: string }
  | { status: "exists"; slug: string }
  | { status: "missing-club" };

/**
 * Give a student access to a club: right away if they have signed in before,
 * otherwise as an invite that is redeemed when they do.
 */
export async function grantStudentAccess({
  clubId,
  student,
  role,
  actor,
}: {
  clubId: string;
  student: RegistryStudent;
  role: ClubAccessRole;
  actor: { id: string; name: string | null; email: string | null };
}): Promise<GrantResult> {
  const uid = student.uid.toLowerCase();
  return prisma.$transaction(async (tx) => {
    const club = await tx.club.findUnique({
      where: { id: clubId },
      select: { id: true, name: true, slug: true },
    });
    if (!club) return { status: "missing-club" };

    const user = await tx.appUser.findFirst({
      where: { email: equalsIgnoringCase(studentEmail(uid)) },
      orderBy: { lastSignedInAt: "desc" },
    });

    // skipDuplicates makes a double submit or a concurrent grant a no-op
    // instead of an error that would abort the transaction.
    const { count } = user
      ? await tx.clubEditor.createMany({
          data: {
            clubId,
            userId: user.id,
            name: user.name ?? student.name,
            email: user.email,
            username: user.username,
            role,
          },
          skipDuplicates: true,
        })
      : await tx.clubAccessInvite.createMany({
          data: {
            clubId,
            studentUid: uid,
            name: student.name,
            role,
            invitedById: actor.id,
            invitedBy: actor.name ?? actor.email,
          },
          skipDuplicates: true,
        });
    if (count === 0) return { status: "exists", slug: club.slug };

    await tx.clubAuditLog.create({
      data: {
        clubId,
        clubName: club.name,
        action: user ? "ACCESS_GRANTED" : "ACCESS_INVITED",
        actorId: actor.id,
        actor: actor.name ?? actor.email,
        actorEmail: actor.email,
        summary: user
          ? `Gave ${student.name} ${roleLabel(role)} access.`
          : `Invited ${student.name} (${uid}) as ${roleLabel(role)}, pending their first sign-in.`,
      },
    });
    return { status: user ? "granted" : "invited", slug: club.slug };
  });
}

/** Turn a student's pending invites into access. Safe to repeat. */
export async function redeemAccessInvites(user: {
  id: string;
  username: string | null;
  name: string | null;
  email: string | null;
}) {
  const uid = studentUid(user.email);
  if (!uid) return;
  const invites = await prisma.clubAccessInvite.findMany({
    where: { studentUid: uid },
    include: { club: { select: { name: true } } },
  });
  if (invites.length === 0) return;

  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    for (const invite of invites) {
      // Deleting first claims the invite, so a parallel sign-in or a
      // revocation in the meantime cannot also act on it.
      const claimed = await tx.clubAccessInvite.deleteMany({
        where: { id: invite.id },
      });
      if (claimed.count === 0) continue;
      const created = await tx.clubEditor.createMany({
        data: {
          clubId: invite.clubId,
          userId: user.id,
          name: user.name ?? invite.name,
          email: user.email,
          username: user.username,
          role: invite.role,
        },
        skipDuplicates: true,
      });
      if (created.count === 0) continue;
      await tx.clubAuditLog.create({
        data: {
          clubId: invite.clubId,
          clubName: invite.club.name,
          action: "ACCESS_GRANTED",
          actorId: invite.invitedById,
          actor: invite.invitedBy,
          summary: `${user.name ?? invite.name} signed in and received the ${roleLabel(invite.role)} access they were invited to.`,
        },
      });
    }
  });
}
