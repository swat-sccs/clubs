import { unstable_rethrow } from "next/navigation";

export const CONNECTION_FAILED =
  "Could not reach the server. Check your connection and try again.";

/**
 * For `useActionState`: turns a dropped connection into the action's own error.
 * Left uncaught, it would replace the whole page with the error screen.
 */
export function reportingFailure<State extends { error: string | null }>(
  action: (previous: State, formData: FormData) => Promise<State>,
) {
  return async (previous: State, formData: FormData): Promise<State> => {
    try {
      return await action(previous, formData);
    } catch (error) {
      unstable_rethrow(error);
      console.error(error);
      return { ...previous, error: CONNECTION_FAILED };
    }
  };
}
