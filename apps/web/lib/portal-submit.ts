// Shared by the public forms ("report a move", "suggest film") and their
// server actions. A "use server" file can only export async functions, so
// these live here.

import type { MoveSubmissionField } from "@redshirt-sports/db/portal";

export type SubmitterField =
  | "submitterRole"
  | "submitterName"
  | "submitterEmail";

/** A field of the "report a move" form, for error messages. */
export type SubmitField =
  | Exclude<MoveSubmissionField, "v" | "type">
  | SubmitterField;

/**
 * What the "report a move" form holds: text as typed (numbers too, so a
 * blank stays blank), and each picked school as its id and name. The server
 * action parses all of it again with the same schema.
 */
export interface MoveFormValues {
  move: string;
  sportSlug: string;
  happenedOn: string;
  playerFirstName: string;
  playerLastName: string;
  playerSuffix: string;
  position: string;
  classYear: string;
  eligibilityYears: string;
  isGradTransfer: boolean;
  heightIn: string;
  weightLb: string;
  jerseyNumber: string;
  espnUrl: string;
  currentSchoolId: string;
  currentSchool: string;
  destinationSchoolId: string;
  destinationSchool: string;
  highSchoolId: string;
  highSchool: string;
  hometownCity: string;
  hometownState: string;
  hsGradYear: string;
  link: string;
  filmUrl: string;
  note: string;
  submitterRole: string;
  submitterName: string;
  submitterEmail: string;
  /** The honeypot: people never see it, so only a script fills it in. */
  website: string;
}

export const EMPTY_MOVE_FORM: MoveFormValues = {
  move: "",
  sportSlug: "",
  happenedOn: "",
  playerFirstName: "",
  playerLastName: "",
  playerSuffix: "",
  position: "",
  classYear: "",
  eligibilityYears: "",
  isGradTransfer: false,
  heightIn: "",
  weightLb: "",
  jerseyNumber: "",
  espnUrl: "",
  currentSchoolId: "",
  currentSchool: "",
  destinationSchoolId: "",
  destinationSchool: "",
  highSchoolId: "",
  highSchool: "",
  hometownCity: "",
  hometownState: "",
  hsGradYear: "",
  link: "",
  filmUrl: "",
  note: "",
  submitterRole: "",
  submitterName: "",
  submitterEmail: "",
  website: "",
};

export type SubmitStepId =
  | "move"
  | "player"
  | "schools"
  | "proof"
  | "you"
  | "review";

/** The form's steps, in order, and the fields each one asks for. */
export const SUBMIT_STEPS: readonly {
  id: SubmitStepId;
  title: string;
  description: string;
  fields: readonly SubmitField[];
}[] = [
  {
    id: "move",
    title: "The move",
    description: "What happened",
    fields: ["move", "sportSlug", "happenedOn"],
  },
  {
    id: "player",
    title: "The player",
    description: "Name, position, size",
    fields: [
      "playerFirstName",
      "playerLastName",
      "playerSuffix",
      "position",
      "classYear",
      "eligibilityYears",
      "isGradTransfer",
      "heightIn",
      "weightLb",
      "jerseyNumber",
      "espnUrl",
    ],
  },
  {
    id: "schools",
    title: "Schools",
    description: "College and high school",
    fields: [
      "currentSchoolId",
      "currentSchool",
      "destinationSchoolId",
      "destinationSchool",
      "highSchoolId",
      "highSchool",
      "hometownCity",
      "hometownState",
      "hsGradYear",
    ],
  },
  {
    id: "proof",
    title: "Proof",
    description: "Links and notes",
    fields: ["link", "filmUrl", "note"],
  },
  {
    id: "you",
    title: "About you",
    description: "So we can follow up",
    fields: ["submitterRole", "submitterName", "submitterEmail"],
  },
  { id: "review", title: "Review", description: "Check and send", fields: [] },
];

/** The fields the "suggest film" form posts. The player comes from the page. */
export const FILM_SUBMIT_FIELDS = [
  "submitterRole",
  "submitterName",
  "submitterEmail",
  "url",
  "title",
  "kind",
  "postedOn",
  "note",
] as const;
export type FilmSubmitField = (typeof FILM_SUBMIT_FIELDS)[number];

export interface SubmitState<Field extends string = SubmitField> {
  status: "idle" | "sent" | "error";
  /** A message for the whole form: thanks, or why it didn't go through. */
  message?: string;
  /** One message per field that needs fixing. */
  errors?: Partial<Record<Field, string>>;
  /** What they typed, so a failed submit doesn't empty the form. */
  values?: Partial<Record<Field, string>>;
}

export type FilmSubmitState = SubmitState<FilmSubmitField>;
