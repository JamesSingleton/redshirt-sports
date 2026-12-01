"use client";

import {
  PORTAL_SPORT_SLUGS,
  SUBMISSION_MOVE_LABELS,
  SUBMISSION_MOVES,
} from "@redshirt-sports/db/portal";
import { Button } from "@redshirt-sports/ui/components/button";
import { Input } from "@redshirt-sports/ui/components/input";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { useActionState, useEffect, useRef } from "react";

import { submitPortalMove } from "@/actions/submit-portal-move";
import {
  control,
  Field,
  Honeypot,
  SubmitterFields,
} from "@/components/portal/submit-fields";
import { portalSportLabel } from "@/components/portal/wire-format";
import type { SubmitField, SubmitState } from "@/lib/portal-submit";

const IDLE: SubmitState = { status: "idle" };

/**
 * The public "report a move" form. Posts to a server action (so it works
 * before the page hydrates), which validates everything again.
 */
export function SubmitForm() {
  const [state, action, pending] = useActionState(submitPortalMove, IDLE);
  const status = useRef<HTMLParagraphElement>(null);
  const value = (name: SubmitField) => state.values?.[name] ?? "";
  const error = (name: SubmitField) => state.errors?.[name];

  // Bring the result into view and to screen readers' attention.
  useEffect(() => {
    if (state.status !== "idle") status.current?.focus();
  }, [state]);

  if (state.status === "sent") {
    return (
      <p
        ref={status}
        tabIndex={-1}
        role="status"
        className="bg-card rounded-xl border p-5 text-sm font-medium outline-none"
      >
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-8" noValidate>
      {state.message ? (
        <p
          ref={status}
          tabIndex={-1}
          role="alert"
          className="border-destructive/40 bg-destructive/10 rounded-md border p-3 text-sm outline-none"
        >
          {state.message}
        </p>
      ) : null}

      <fieldset className="flex flex-col gap-4">
        <legend className="font-display mb-3 text-xl font-extrabold">
          The player
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            name="playerFirstName"
            label="First name"
            required
            error={error("playerFirstName")}
          >
            {(props) => (
              <Input
                {...props}
                defaultValue={value("playerFirstName")}
                maxLength={80}
                autoComplete="off"
              />
            )}
          </Field>
          <Field
            name="playerLastName"
            label="Last name"
            required
            error={error("playerLastName")}
          >
            {(props) => (
              <Input
                {...props}
                defaultValue={value("playerLastName")}
                maxLength={80}
                autoComplete="off"
              />
            )}
          </Field>
          <Field
            name="sportSlug"
            label="Sport"
            required
            error={error("sportSlug")}
          >
            {(props) => (
              <select
                {...props}
                className={control}
                // React resets the form after each submit; a fresh select picks up its defaultValue again.
                key={value("sportSlug")}
                defaultValue={value("sportSlug")}
              >
                <option value="">Choose a sport</option>
                {PORTAL_SPORT_SLUGS.map((slug) => (
                  <option key={slug} value={slug}>
                    {portalSportLabel(slug)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="position" label="Position" error={error("position")}>
            {(props) => (
              <Input
                {...props}
                defaultValue={value("position")}
                maxLength={40}
              />
            )}
          </Field>
        </div>
        <Field
          name="currentSchool"
          label="Current school"
          hint="The school they're at now, or were at before this move."
          required
          error={error("currentSchool")}
        >
          {(props) => (
            <Input
              {...props}
              defaultValue={value("currentSchool")}
              maxLength={120}
            />
          )}
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="font-display mb-3 text-xl font-extrabold">
          What happened
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="move" label="The move" required error={error("move")}>
            {(props) => (
              <select
                {...props}
                className={control}
                // React resets the form after each submit; a fresh select picks up its defaultValue again.
                key={value("move")}
                defaultValue={value("move")}
              >
                <option value="">Choose one</option>
                {SUBMISSION_MOVES.map((move) => (
                  <option key={move} value={move}>
                    {SUBMISSION_MOVE_LABELS[move]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="happenedOn" label="Date" error={error("happenedOn")}>
            {(props) => (
              <Input
                {...props}
                type="date"
                defaultValue={value("happenedOn")}
              />
            )}
          </Field>
        </div>
        <Field
          name="destinationSchool"
          label="New school"
          hint="Needed for a commitment."
          error={error("destinationSchool")}
        >
          {(props) => (
            <Input
              {...props}
              defaultValue={value("destinationSchool")}
              maxLength={120}
            />
          )}
        </Field>
        <Field
          name="link"
          label="Link"
          hint="A post or announcement that confirms it. Starts with https://"
          error={error("link")}
        >
          {(props) => (
            <Input
              {...props}
              type="url"
              inputMode="url"
              placeholder="https://"
              defaultValue={value("link")}
              maxLength={500}
            />
          )}
        </Field>
        <Field
          name="note"
          label="Anything else"
          // Players paste their NCAA (Eligibility Center) ID out of habit; we don't keep it.
          hint={`Needed if you chose "${SUBMISSION_MOVE_LABELS.other}". Please don't include your NCAA ID or any other account numbers. We don't need them.`}
          error={error("note")}
        >
          {(props) => (
            <textarea
              {...props}
              className={cn(control, "h-28 py-2")}
              defaultValue={value("note")}
              maxLength={1000}
            />
          )}
        </Field>
      </fieldset>

      <SubmitterFields value={value} error={error} />

      <Honeypot />

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send to the editors"}
        </Button>
      </div>
    </form>
  );
}
