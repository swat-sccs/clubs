import { startTransition, type FormEvent } from "react";

/**
 * React 19 resets every uncontrolled field after a `<form action>` submission
 * finishes, even when the server action returns a validation error, which
 * wipes what the user typed. Submitting through a transition from `onSubmit`
 * keeps the fields intact while `useActionState` and `useFormStatus` still
 * report the pending state. Keep the `action` prop on the form as well so the
 * form still works before hydration.
 */
export function submitWithoutReset(
  event: FormEvent<HTMLFormElement>,
  action: (formData: FormData) => void,
) {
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
  startTransition(() => action(formData));
}
