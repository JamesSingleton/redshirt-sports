import { parseEspnPlayerUrl } from "@redshirt-sports/clients/espn";
import { z } from "zod";

import {
  FILM_KINDS,
  isValidPosition,
  PLAYER_CLASS_CODES,
  PLAYER_SUBMITTER_ROLES,
  PORTAL_SPORT_SLUGS,
} from "./constants";
import { parseFilmUrl } from "./film";

/**
 * What the public forms send, and what `player_submissions.payload` stores:
 * a reported move ("report a move") or a film link for a player ("suggest
 * film"). One schema for the forms, the server actions, and the admin inbox,
 * so they can't drift.
 *
 * Version 1 payloads predate film and carry no `type`: they read as moves.
 * Version 3 asks for everything an editor would otherwise look up (class,
 * eligibility, size, hometown, high school, profile links) and can name a
 * school from our lists by id. The id is only a pointer: the server checks it
 * and copies the school's name, and a submission never adds a school.
 */

/** What the submitter says happened. "other" covers visits, offers, corrections. */
export const SUBMISSION_MOVES = [
  "entered",
  "announced",
  "committed",
  "withdrew",
  "other",
] as const;
export type SubmissionMove = (typeof SUBMISSION_MOVES)[number];

export const SUBMISSION_MOVE_LABELS: Record<SubmissionMove, string> = {
  entered: "Entered the transfer portal",
  announced: "Announced they'll enter (portal not open yet)",
  committed: "Committed to a new school",
  withdrew: "Withdrew from the portal",
  other: "Something else",
};

export const SUBMITTER_ROLE_LABELS: Record<
  (typeof PLAYER_SUBMITTER_ROLES)[number],
  string
> = {
  player: "The player",
  parent: "A parent or guardian",
  coach: "A coach",
  agent: "An agent or representative",
  other: "Someone else",
};

const text = (max: number) => z.string().trim().max(max);
const required = (label: string, max: number) =>
  // Missing reads the same as blank.
  z
    .string({ message: `${label} is required.` })
    .trim()
    .max(max)
    .min(1, `${label} is required.`);
/** Optional text: blank becomes absent. */
const optional = (max: number) =>
  text(max)
    .optional()
    .transform((value) => value || undefined);

/** A calendar day as the date input sends it, not in the future; blank is absent. */
const pastDay = z
  .string()
  .trim()
  .superRefine((value, context) => {
    // One message per problem: the wrong shape, then an impossible day.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      context.addIssue({
        code: "custom",
        message: "Use a date like 2026-01-15.",
      });
      return;
    }
    const time = Date.parse(value);
    // A real calendar day reads back the same (Feb 31 doesn't).
    const real =
      !Number.isNaN(time) &&
      new Date(time).toISOString().slice(0, 10) === value;
    if (!real) {
      context.addIssue({ code: "custom", message: "Not a real date." });
    } else if (time > Date.now() + 86_400_000) {
      context.addIssue({
        code: "custom",
        message: "That date is in the future.",
      });
    }
  })
  .optional()
  .or(z.literal("").transform(() => undefined));

/** Blank or missing is absent; anything typed must be a whole number in range. */
const optionalInt = (min: number, max: number, message: string) =>
  z.preprocess(
    (value) =>
      value === "" || value === null || value === undefined ? undefined : value,
    z.coerce
      .number({ message })
      .int(message)
      .min(min, message)
      .max(max, message)
      .optional(),
  );

/** An optional https link. */
const httpsLink = (message: string) =>
  text(500)
    .refine((value) => value === "" || /^https:\/\/\S+$/.test(value), {
      message,
    })
    .optional()
    .transform((value) => value || undefined);

/** A school picked from our list: its id. Blank is none. */
const schoolId = z
  .string()
  .trim()
  .max(64)
  .regex(/^[\w-]*$/, "Pick the school again.")
  .optional()
  .transform((value) => value || undefined);

const moveFields = {
  v: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(3),
  type: z.literal("move"),
  move: z.enum(SUBMISSION_MOVES, { message: "Pick what happened." }),
  sportSlug: z.enum(PORTAL_SPORT_SLUGS as [string, ...string[]], {
    message: "Pick a sport.",
  }),
  /** The day it happened, as the date picker sends it. */
  happenedOn: pastDay,

  playerFirstName: required("The player's first name", 80),
  playerLastName: required("The player's last name", 80),
  playerSuffix: optional(10),
  /** A code for the sport ("QB"); older rows hold free text. */
  position: optional(40),
  classYear: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .enum(PLAYER_CLASS_CODES as [string, ...string[]], {
        message: "Pick a class.",
      })
      .optional(),
  ),
  eligibilityYears: optionalInt(0, 6, "Use a number from 0 to 6."),
  isGradTransfer: z.boolean().optional(),
  heightIn: optionalInt(48, 96, "Pick a height."),
  weightLb: optionalInt(80, 500, "Use pounds, from 80 to 500."),
  jerseyNumber: optionalInt(0, 99, "Use a number from 0 to 99."),
  espnUrl: text(300)
    .refine((value) => value === "" || parseEspnPlayerUrl(value) !== null, {
      message:
        "Paste the player's ESPN profile link, like espn.com/college-football/player/_/id/…",
    })
    .optional()
    .transform((value) => value || undefined),

  currentSchoolId: schoolId,
  currentSchool: required("The player's current school", 120),
  destinationSchoolId: schoolId,
  destinationSchool: optional(120),
  highSchoolId: optionalInt(
    1,
    Number.MAX_SAFE_INTEGER,
    "Pick the high school again.",
  ),
  highSchool: optional(120),
  hometownCity: optional(80),
  hometownState: optional(40),
  hsGradYear: optionalInt(1990, 2100, "Use a year like 2023."),

  link: httpsLink("The link must start with https://"),
  filmUrl: text(500)
    .superRefine((value, context) => {
      if (!value) return;
      const parsed = parseFilmUrl(value);
      if (!parsed.ok)
        context.addIssue({ code: "custom", message: parsed.error });
    })
    .optional()
    .transform((value) => value || undefined),
  note: optional(1000),
};

export type MoveSubmissionField = keyof typeof moveFields;

/**
 * The checks that look at more than one field. Shared with the form, which
 * runs them on one step's fields while later steps are still blank.
 */
export function moveSubmissionRules(payload: {
  move?: string;
  sportSlug?: string;
  position?: string;
  destinationSchool?: string;
  note?: string;
  v?: number;
}): { path: MoveSubmissionField; message: string }[] {
  const issues: { path: MoveSubmissionField; message: string }[] = [];
  if (payload.move === "committed" && !payload.destinationSchool?.trim()) {
    issues.push({
      path: "destinationSchool",
      message: "Which school did they commit to?",
    });
  }
  if (payload.move === "other" && !payload.note?.trim()) {
    issues.push({ path: "note", message: "Tell us what happened." });
  }
  // Older rows typed the position; the form picks one for the sport.
  if (
    (payload.v ?? 3) >= 3 &&
    payload.position &&
    payload.sportSlug &&
    !isValidPosition(payload.sportSlug, payload.position)
  ) {
    issues.push({
      path: "position",
      message: "Pick a position for the sport.",
    });
  }
  return issues;
}

/** A reported move. */
export const moveSubmissionSchema = z
  .object(moveFields)
  .superRefine((payload, context) => {
    for (const issue of moveSubmissionRules(payload)) {
      context.addIssue({
        code: "custom",
        path: [issue.path],
        message: issue.message,
      });
    }
  });

export type MoveSubmission = z.infer<typeof moveSubmissionSchema>;

/**
 * A link to film of a player already on the site. The action fills
 * `playerId`, `playerName`, and `sportSlug` from the published profile, never
 * from what the form sends, so a submission can't name someone else.
 */
export const filmSubmissionSchema = z.object({
  v: z.literal(2).default(2),
  type: z.literal("film"),
  playerId: z.number().int().positive(),
  playerName: z.string().min(1).max(200),
  sportSlug: z.string().min(1).max(40),
  url: required("The film link", 500).superRefine((value, context) => {
    // Blank is the "required" message's job.
    if (!value) return;
    const parsed = parseFilmUrl(value);
    if (!parsed.ok) context.addIssue({ code: "custom", message: parsed.error });
  }),
  title: required("A title", 120),
  kind: z.enum(FILM_KINDS, { message: "Pick what kind of film it is." }),
  postedOn: pastDay,
  note: optional(1000),
});

export type FilmSubmission = z.infer<typeof filmSubmissionSchema>;

/** Version 1 rows (and the move form) carry no `type`: they're moves. */
const withType = (value: unknown) =>
  value && typeof value === "object" && !("type" in value)
    ? { ...value, type: "move" }
    : value;

/** Any stored submission payload. */
export const submissionPayloadSchema = z.preprocess(
  withType,
  z.discriminatedUnion("type", [moveSubmissionSchema, filmSubmissionSchema]),
);

export type SubmissionPayload = z.infer<typeof submissionPayloadSchema>;

/** Who's telling us, so we can follow up. Never published. */
export const submitterSchema = z.object({
  submitterRole: z.enum(PLAYER_SUBMITTER_ROLES, {
    message: "Tell us who you are.",
  }),
  submitterName: required("Your name", 120),
  submitterEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email("Enter a valid email address.")),
});

export type Submitter = z.infer<typeof submitterSchema>;
