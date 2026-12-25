"use client";

import { useActionState } from "react";
import { Camera, LoaderCircle } from "lucide-react";
import {
  updateClubLogo,
  type ClubLogoState,
} from "@/app/clubs/[slug]/edit/actions";
import ClubAvatar from "@/components/ClubAvatar";
import { reportingFailure } from "@/lib/connection";
import { hasOversizedImage, IMAGE_TOO_BIG } from "@/lib/image-limits";
import { cn } from "@/lib/utils";

const INITIAL_STATE: ClubLogoState = { error: null, uploaded: false };

export default function ClubLogoUpload({
  id,
  slug,
  name,
  hasLogo,
  className,
}: {
  id: string;
  slug: string;
  name: string;
  hasLogo: boolean;
  className?: string;
}) {
  // A failed retry should not make a just-uploaded logo disappear, so keep the
  // last successful upload's flags when the next attempt returns an error.
  const action = async (
    previous: ClubLogoState,
    formData: FormData,
  ): Promise<ClubLogoState> => {
    if (hasOversizedImage(formData, "logo")) {
      return { ...previous, error: IMAGE_TOO_BIG };
    }
    const next = await updateClubLogo(slug, previous, formData);
    return {
      ...next,
      uploaded: next.uploaded || previous.uploaded,
      version: next.version ?? previous.version,
    };
  };
  const [state, formAction, pending] = useActionState(
    reportingFailure(action),
    INITIAL_STATE,
  );

  return (
    <div className="shrink-0">
      <div className="relative w-fit">
        <ClubAvatar
          id={id}
          name={name}
          hasLogo={hasLogo || state.uploaded}
          version={state.version}
          className={className}
        />
        <form action={formAction}>
          <label
            title={hasLogo ? "Replace club logo" : "Upload club logo"}
            className={cn(
              "absolute -bottom-1 -right-1 flex size-8 cursor-pointer items-center justify-center rounded-full border-2 border-background bg-sccs-orange text-sccs-ink shadow-md transition-transform hover:scale-105 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foreground",
              pending && "pointer-events-none opacity-70",
            )}
          >
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Camera className="size-4" />
            )}
            <span className="sr-only">
              {hasLogo ? "Replace club logo" : "Upload club logo"}
            </span>
            <input
              type="file"
              name="logo"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={pending}
              className="sr-only"
              onChange={(event) => {
                if (event.currentTarget.files?.length) {
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
          </label>
        </form>
      </div>
      {state.error && (
        <p role="alert" className="mt-2 max-w-44 text-xs font-medium text-destructive">
          {state.error}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {state.uploaded && !state.error ? "Club logo uploaded." : ""}
      </p>
    </div>
  );
}
