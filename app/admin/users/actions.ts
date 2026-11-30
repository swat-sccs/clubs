"use server";

import { revalidatePath } from "next/cache";
import { requireFullAdmin } from "@/lib/authorization";
import { prisma } from "@/lib/db";

export type AdminAccessState = {
  error: string | null;
  message: string | null;
};

function targetLabel(user: {
  username: string | null;
  name: string | null;
  email: string | null;
}) {
  return user.name ?? user.username ?? user.email ?? "SCCS user";
}

export async function updateAdminRole(
  _previous: AdminAccessState,
  formData: FormData,
): Promise<AdminAccessState> {
  const session = await requireFullAdmin("/admin/users");
  const userId = String(formData.get("userId") ?? "");
  const requestedRole = String(formData.get("role") ?? "");
  if (
    !userId ||
    userId.length > 128 ||
    !["user", "ose-admin", "admin"].includes(requestedRole)
  ) {
    return { error: "Invalid administrator role update.", message: null };
  }
  if (userId === session.user.id) {
    return {
      error: "You cannot change your own administrator access.",
      message: null,
    };
  }

  const isAppAdmin = requestedRole === "admin";
  const isOseAdmin = requestedRole === "ose-admin";
  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.appUser.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        isAppAdmin: true,
        isDirectoryAdmin: true,
        isOseAdmin: true,
      },
    });
    if (!user) return null;
    if (user.isDirectoryAdmin && requestedRole !== "admin") {
      return { user, changed: false, error: "This Admin role is managed by the SCCS group." };
    }
    if (user.isAppAdmin === isAppAdmin && user.isOseAdmin === isOseAdmin) {
      return { user, changed: false };
    }

    await tx.appUser.update({
      where: { id: user.id },
      data: { isAppAdmin, isOseAdmin },
    });
    const label = targetLabel(user);
    const previousRole = user.isAppAdmin
      ? "Admin"
      : user.isOseAdmin
        ? "OSE Admin"
        : "user";
    const nextRole = isAppAdmin ? "Admin" : isOseAdmin ? "OSE Admin" : "user";
    await tx.clubAuditLog.create({
      data: {
        clubName: "Application administration",
        action: isAppAdmin
          ? "ADMIN_ACCESS_GRANTED"
          : isOseAdmin
            ? "OSE_ADMIN_ACCESS_GRANTED"
            : user.isOseAdmin
              ? "OSE_ADMIN_ACCESS_REVOKED"
              : "ADMIN_ACCESS_REVOKED",
        actorId: session.user.id,
        actor: session.user.name ?? session.user.email,
        actorEmail: session.user.email,
        summary: `Changed ${label}'s role from ${previousRole} to ${nextRole}.`,
      },
    });
    return { user, changed: true, error: null };
  });

  if (!result) {
    return { error: "That user no longer exists.", message: null };
  }
  if (result.error) return { error: result.error, message: null };

  revalidatePath("/admin");
  revalidatePath("/admin/users");
  revalidatePath("/admin/activity");
  const label = targetLabel(result.user);
  if (!result.changed) {
    return {
      error: null,
      message: `${label} already has that role.`,
    };
  }
  return {
    error: null,
    message: `${label}'s role is now ${isAppAdmin ? "Admin" : isOseAdmin ? "OSE Admin" : "User"}.`,
  };
}
