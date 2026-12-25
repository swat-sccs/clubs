"use client";

import { useActionState, useEffect, useState } from "react";
import {
  grantClubAccess,
  revokeClubInvite,
} from "@/app/admin/assignments/actions";
import type { AccessActionState } from "@/app/admin/assignments/actions";
import { reportingFailure } from "@/lib/connection";
import type { RegistryStudent } from "@/lib/registry";

const SEARCH_DEBOUNCE_MS = 300;

type StudentSearchState = { students: RegistryStudent[]; error: string | null };

const initialState: AccessActionState = { error: null, message: null };
const noResults: StudentSearchState = { students: [], error: null };

async function searchStudents(
  query: string,
  signal: AbortSignal,
): Promise<StudentSearchState> {
  const response = await fetch("/api/admin/students/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    signal,
  });
  if (!response.ok) throw new Error(`Search failed (${response.status})`);
  return response.json();
}

export type PendingInvite = {
  id: string;
  name: string;
  role: "OWNER" | "EDITOR";
  invitedAtLabel: string;
};

function ActionMessage({ state }: { state: AccessActionState }) {
  if (!state.error && !state.message) return null;
  return (
    <p
      role={state.error ? "alert" : "status"}
      className={
        state.error
          ? "mt-2 text-sm text-destructive"
          : "mt-2 text-sm text-green-700"
      }
    >
      {state.error ?? state.message}
    </p>
  );
}

export function AddStudentForm({ clubId }: { clubId: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<
    StudentSearchState & { query: string }
  >({ ...noResults, query: "" });
  const [state, action, pending] = useActionState(
    reportingFailure(
      async (previous: AccessActionState, formData: FormData) => {
        const next = await grantClubAccess(previous, formData);
        if (!next.error) setQuery("");
        return next;
      },
    ),
    initialState,
  );
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const search = new AbortController();
    const timeout = window.setTimeout(async () => {
      const next = await searchStudents(term, search.signal).catch(() => ({
        students: [],
        error: "Search failed. Try again.",
      }));
      // A slower response for an earlier query must not replace this one.
      if (!search.signal.aborted) setResults({ ...next, query: term });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      search.abort();
      window.clearTimeout(timeout);
    };
  }, [term]);

  const searching = term.length >= 2 && results.query !== term;
  const shown = term.length >= 2 && !searching ? results : noResults;

  return (
    <form
      action={action}
      // Enter in the search box has nothing to submit until there are results.
      onSubmit={(event) => {
        if (shown.students.length === 0) event.preventDefault();
      }}
      className="mt-4 rounded-xl border border-border p-4"
    >
      <input type="hidden" name="clubId" value={clubId} />
      <label className="block text-sm font-medium text-foreground">
        Add a student
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name or Swarthmore username"
          autoComplete="off"
          maxLength={100}
          className="mt-1 block h-10 w-full rounded-xl border border-border bg-background px-3 text-foreground"
        />
      </label>
      <p aria-live="polite" className="mt-2 text-sm text-muted-foreground">
        {searching
          ? "Searching…"
          : (shown.error ??
            (term.length >= 2 && shown.students.length === 0
              ? "No current student matches."
              : ""))}
      </p>
      {shown.students.length > 0 && (
        <>
          <fieldset className="max-h-56 overflow-y-auto">
            <legend className="sr-only">Matching students</legend>
            {shown.students.map((student) => (
              <label
                key={student.uid}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"
              >
                <input
                  type="radio"
                  name="studentUid"
                  value={student.uid}
                  required
                />
                <span className="font-medium text-foreground">
                  {student.name}
                </span>
                <span className="text-muted-foreground">
                  {student.uid} · {student.classYear}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="min-w-40 flex-1 text-sm font-medium text-foreground">
              Access role
              <select
                name="role"
                defaultValue="EDITOR"
                className="mt-1 block h-10 w-full rounded-xl border border-border bg-background px-3 text-foreground"
              >
                <option value="OWNER">Owner</option>
                <option value="EDITOR">Editor</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={pending}
              className="h-10 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted disabled:cursor-wait disabled:opacity-60"
            >
              {pending ? "Adding…" : "Give access"}
            </button>
          </div>
        </>
      )}
      <ActionMessage state={state} />
    </form>
  );
}

function PendingInviteRow({ invite }: { invite: PendingInvite }) {
  const [state, action, pending] = useActionState(
    reportingFailure(revokeClubInvite),
    initialState,
  );
  return (
    <li className="rounded-xl border border-dashed border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{invite.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Invited {invite.invitedAtLabel}, waiting for their first sign-in
          </p>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold tracking-wide text-muted-foreground">
          {invite.role === "OWNER" ? "Owner" : "Editor"}
        </span>
      </div>
      <form action={action} className="mt-3">
        <input type="hidden" name="inviteId" value={invite.id} />
        <button
          type="submit"
          disabled={pending}
          className="text-sm font-semibold text-destructive underline decoration-destructive/40 underline-offset-4 disabled:opacity-60"
        >
          {pending ? "Withdrawing…" : "Withdraw invite"}
        </button>
        <ActionMessage state={state} />
      </form>
    </li>
  );
}

export function PendingInvites({ invites }: { invites: PendingInvite[] }) {
  if (invites.length === 0) return null;
  return (
    <ul className="mt-3 space-y-3" aria-label="Pending invites">
      {invites.map((invite) => (
        <PendingInviteRow key={invite.id} invite={invite} />
      ))}
    </ul>
  );
}
