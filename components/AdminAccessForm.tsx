"use client";

import { useActionState } from "react";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import {
  updateAdminRole,
  type AdminAccessState,
} from "@/app/admin/users/actions";
import { reportingFailure } from "@/lib/connection";

const INITIAL_STATE: AdminAccessState = { error: null, message: null };

export default function AdminAccessForm({
  userId,
  role,
}: {
  userId: string;
  role: "user" | "ose-admin" | "admin";
}) {
  const [state, action, pending] = useActionState(
    reportingFailure(updateAdminRole),
    INITIAL_STATE,
  );

  return (
    <form action={action} className="flex flex-col items-start gap-2 sm:items-end">
      <input type="hidden" name="userId" value={userId} />
      <div className="flex items-center gap-2">
        <select
          name="role"
          defaultValue={role}
          aria-label="Administrator role"
          className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
        >
          <option value="user">User</option>
          <option value="ose-admin">OSE Admin</option>
          <option value="admin">Admin</option>
        </select>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-9 items-center gap-2 rounded-xl bg-sccs px-3 text-sm font-semibold text-white hover:bg-sccs/90 disabled:opacity-60"
        >
          {pending ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <ShieldCheck className="size-4" />
          )}
          {pending ? "Saving…" : "Save role"}
        </button>
      </div>
      {(state.error || state.message) && (
        <p
          role={state.error ? "alert" : "status"}
          className={
            state.error
              ? "max-w-sm text-sm text-destructive"
              : "max-w-sm text-sm text-muted-foreground"
          }
        >
          {state.error ?? state.message}
        </p>
      )}
    </form>
  );
}
