"use server";

import { requireFullAdmin } from "@/lib/authorization";
import { getAuditLogPage, type AuditLogPage } from "@/lib/audit-log";

export async function loadAuditLog(
  cursor: string | null,
): Promise<AuditLogPage> {
  await requireFullAdmin("/admin/activity");
  return getAuditLogPage(cursor);
}
