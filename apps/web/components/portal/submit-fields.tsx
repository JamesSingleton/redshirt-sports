import {
  PLAYER_SUBMITTER_ROLES,
  SUBMITTER_ROLE_LABELS,
} from "@redshirt-sports/db/portal";
import { Input } from "@redshirt-sports/ui/components/input";
import type { ReactNode } from "react";

// Pieces both public forms share: "report a move" and "suggest film".

export const control =
  "border-input bg-background focus-visible:ring-ring h-9 w-full rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-2 aria-invalid:border-destructive";

/** A labelled control with its error message wired for screen readers. */
export function Field({
  name,
  label,
  hint,
  error,
  required = false,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (props: {
    id: string;
    name: string;
    required: boolean;
    "aria-invalid": boolean | undefined;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = `submit-${name}`;
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required ? null : (
          <span className="text-muted-foreground font-normal"> (optional)</span>
        )}
      </label>
      {children({
        id,
        name,
        required,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })}
      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Who's telling us. Never published. */
export function SubmitterFields({
  value,
  error,
}: {
  value: (name: "submitterRole" | "submitterName" | "submitterEmail") => string;
  error: (
    name: "submitterRole" | "submitterName" | "submitterEmail",
  ) => string | undefined;
}) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="font-display mb-1 text-xl font-extrabold">
        About you
      </legend>
      <p className="text-muted-foreground mb-2 text-sm">
        So an editor can follow up. We never publish this.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="submitterRole"
          label="You are"
          required
          error={error("submitterRole")}
        >
          {(props) => (
            <select
              {...props}
              className={control}
              // React resets the form after each submit; a fresh select picks up its defaultValue again.
              key={value("submitterRole")}
              defaultValue={value("submitterRole")}
            >
              <option value="">Choose one</option>
              {PLAYER_SUBMITTER_ROLES.map((role) => (
                <option key={role} value={role}>
                  {SUBMITTER_ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field
          name="submitterName"
          label="Your name"
          required
          error={error("submitterName")}
        >
          {(props) => (
            <Input
              {...props}
              defaultValue={value("submitterName")}
              maxLength={120}
              autoComplete="name"
            />
          )}
        </Field>
      </div>
      <Field
        name="submitterEmail"
        label="Your email"
        required
        error={error("submitterEmail")}
      >
        {(props) => (
          <Input
            {...props}
            type="email"
            defaultValue={value("submitterEmail")}
            maxLength={254}
            autoComplete="email"
          />
        )}
      </Field>
    </fieldset>
  );
}

/** A trap for scripts that fill every field. Hidden from people and assistive tech. */
export function Honeypot() {
  return (
    <div className="hidden" aria-hidden>
      <label htmlFor="submit-website">Website</label>
      <input
        id="submit-website"
        name="website"
        type="text"
        tabIndex={-1}
        autoComplete="off"
      />
    </div>
  );
}
