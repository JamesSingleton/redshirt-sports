"use client";

import { FILM_KIND_LABELS, FILM_KINDS } from "@redshirt-sports/db/portal";
import { Button } from "@redshirt-sports/ui/components/button";
import { Input } from "@redshirt-sports/ui/components/input";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { useActionState, useEffect, useRef } from "react";

import { submitPlayerFilm } from "@/actions/submit-player-film";
import {
  control,
  Field,
  Honeypot,
  SubmitterFields,
} from "@/components/portal/submit-fields";
import type { FilmSubmitField, FilmSubmitState } from "@/lib/portal-submit";

const IDLE: FilmSubmitState = { status: "idle" };

/**
 * "Suggest film" for one player. Posts to a server action (so it works before
 * the page hydrates), which checks the link and looks the player up again.
 */
export function FilmSubmitForm({
  playerId,
  playerName,
}: {
  playerId: number;
  playerName: string;
}) {
  const [state, action, pending] = useActionState(submitPlayerFilm, IDLE);
  const status = useRef<HTMLParagraphElement>(null);
  const value = (name: FilmSubmitField) => state.values?.[name] ?? "";
  const error = (name: FilmSubmitField) => state.errors?.[name];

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
      <input type="hidden" name="playerId" value={playerId} />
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
          The film
        </legend>
        <Field
          name="url"
          label="Link"
          hint="Hudl, YouTube, X, Instagram, MaxPreps, or Vimeo. Starts with https://"
          required
          error={error("url")}
        >
          {(props) => (
            <Input
              {...props}
              type="url"
              inputMode="url"
              placeholder="https://"
              defaultValue={value("url")}
              maxLength={500}
            />
          )}
        </Field>
        <Field
          name="title"
          label="Title"
          hint={`What it shows, e.g. "${playerName} senior season highlights".`}
          required
          error={error("title")}
        >
          {(props) => (
            <Input {...props} defaultValue={value("title")} maxLength={120} />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="kind" label="Kind" required error={error("kind")}>
            {(props) => (
              <select
                {...props}
                className={control}
                // React resets the form after each submit; a fresh select picks up its defaultValue again.
                key={value("kind")}
                defaultValue={value("kind")}
              >
                <option value="">Choose one</option>
                {FILM_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {FILM_KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="postedOn" label="Posted" error={error("postedOn")}>
            {(props) => (
              <Input {...props} type="date" defaultValue={value("postedOn")} />
            )}
          </Field>
        </div>
        <Field name="note" label="Anything else" error={error("note")}>
          {(props) => (
            <textarea
              {...props}
              className={cn(control, "h-24 py-2")}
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
