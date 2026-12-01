// Shared by the public forms ("report a move", "suggest film") and their
// server actions. A "use server" file can only export async functions, so
// these live here.

/** The fields the form posts, by input name. */
export const SUBMIT_FIELDS = [
  "submitterRole",
  "submitterName",
  "submitterEmail",
  "playerFirstName",
  "playerLastName",
  "sportSlug",
  "position",
  "currentSchool",
  "move",
  "destinationSchool",
  "happenedOn",
  "link",
  "note",
] as const;
export type SubmitField = (typeof SUBMIT_FIELDS)[number];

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
