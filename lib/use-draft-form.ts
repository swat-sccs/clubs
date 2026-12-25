import { unstable_rethrow } from "next/navigation";
import {
  useActionState,
  useState,
  useTransition,
  type FormEvent,
} from "react";

const SEND_FAILED =
  "Could not send this, but your text is still here. Check your connection and try again. If it keeps failing, copy your text and reload the page.";

/**
 * `useActionState` for forms people type a lot into. On its own it loses the
 * text twice over: React 19 resets the fields once an action finishes, even
 * when the action returns an error, and a dropped connection replaces the
 * whole page with the error screen. `submit` sends the form without either.
 *
 * Give the form both `action={formAction}` and `onSubmit={submit}`, so it also
 * works before the page's JavaScript has loaded.
 */
export function useDraftForm<State extends { error: string | null }>(
  action: (
    previous: Awaited<State>,
    formData: FormData,
  ) => Promise<Awaited<State>>,
  initialState: Awaited<State>,
  /** What to show when the form could not be sent. */
  onFailure: (state: Awaited<State>) => Awaited<State> = () => ({
    ...initialState,
    error: SEND_FAILED,
  }),
) {
  const [actionState, formAction, actionPending] = useActionState(
    action,
    initialState,
  );
  const [submitted, setSubmitted] = useState<Awaited<State> | null>(null);
  const [submitting, startTransition] = useTransition();
  const state = submitted ?? actionState;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (
      (submitter instanceof HTMLButtonElement ||
        submitter instanceof HTMLInputElement) &&
      submitter.name
    ) {
      formData.append(submitter.name, submitter.value);
    }
    startTransition(async () => {
      try {
        setSubmitted(await action(state, formData));
      } catch (error) {
        unstable_rethrow(error); // the redirect after a successful save
        console.error(error);
        setSubmitted(onFailure(state));
      }
    });
  }

  return { state, formAction, submit, pending: actionPending || submitting };
}
