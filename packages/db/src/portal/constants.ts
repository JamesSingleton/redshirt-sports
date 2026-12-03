/**
 * Shared vocabulary for players, recruitments, and the transfer portal wire.
 * The database check constraints in `schema.ts` are built from these arrays, so
 * adding a value here means generating a migration that alters the check.
 */

export const RECRUITMENT_KINDS = ["transfer", "high_school"] as const;
export type RecruitmentKind = (typeof RECRUITMENT_KINDS)[number];

export const RECRUITMENT_STATUSES = [
  // Staged: the player said they'll enter the transfer portal before the
  // window opened. Never published; `entered` takes over once they're in.
  "announced",
  "entered",
  "committed",
  "signed",
  "enrolled",
  "withdrawn",
] as const;
export type RecruitmentStatus = (typeof RECRUITMENT_STATUSES)[number];

/** Statuses that end a recruitment. A player can only have one open recruitment per sport. */
export const CLOSED_RECRUITMENT_STATUSES = [
  "enrolled",
  "withdrawn",
] as const satisfies readonly RecruitmentStatus[];

export const RECRUITMENT_EVENT_TYPES = [
  "announced",
  "entered",
  "offered",
  "contacted",
  "visit_scheduled",
  "visited",
  "coach_visit",
  "committed",
  "decommitted",
  "signed",
  "enrolled",
  "withdrew",
] as const;
export type RecruitmentEventType = (typeof RECRUITMENT_EVENT_TYPES)[number];

/** Event types that name a school. The rest must not carry one. */
export const SCHOOL_EVENT_TYPES = [
  "offered",
  "contacted",
  "visit_scheduled",
  "visited",
  "coach_visit",
  "committed",
  "decommitted",
  "signed",
  "enrolled",
] as const satisfies readonly RecruitmentEventType[];

/**
 * A school's reported interest in a player: an offer, contact, or a visit.
 * These name a school but never change the recruitment's status, and they
 * aren't tracker rows; the player page lists them.
 */
export const INTEREST_EVENT_TYPES = [
  "offered",
  "contacted",
  "visit_scheduled",
  "visited",
  "coach_visit",
] as const satisfies readonly RecruitmentEventType[];
export type InterestEventType = (typeof INTEREST_EVENT_TYPES)[number];

/** The player visiting a campus, planned or made. A coach visiting them is `coach_visit`. */
export const VISIT_EVENT_TYPES = [
  "visit_scheduled",
  "visited",
] as const satisfies readonly RecruitmentEventType[];

export const VISIT_TYPES = ["official", "unofficial"] as const;
export type VisitType = (typeof VISIT_TYPES)[number];

export const VISIT_TYPE_LABELS: Record<VisitType, string> = {
  official: "Official",
  unofficial: "Unofficial",
};

export function isVisitEventType(
  type: string,
): type is (typeof VISIT_EVENT_TYPES)[number] {
  return (VISIT_EVENT_TYPES as readonly string[]).includes(type);
}

export function isInterestEventType(type: string): type is InterestEventType {
  return (INTEREST_EVENT_TYPES as readonly string[]).includes(type);
}

/** Where we learned of a move. Internal only: never published. */
export const EVENT_SOURCE_TYPES = [
  "social",
  "email",
  "school",
  "reporter",
  "submission",
  "redshirt",
] as const;
export type EventSourceType = (typeof EVENT_SOURCE_TYPES)[number];

export const PORTAL_PUSH_TRIGGERS = ["admin", "cron"] as const;
export type PortalPushTrigger = (typeof PORTAL_PUSH_TRIGGERS)[number];

export const PLAYER_SUBMISSION_STATUSES = [
  "new",
  "accepted",
  "rejected",
  "spam",
] as const;
export type PlayerSubmissionStatus =
  (typeof PLAYER_SUBMISSION_STATUSES)[number];

export const PLAYER_SUBMITTER_ROLES = [
  "player",
  "parent",
  "coach",
  "agent",
  "other",
] as const;

/** Class at the time a player enters the portal. The code doubles as the abbreviation. */
export const PLAYER_CLASSES = [
  { code: "FR", label: "Freshman" },
  { code: "RS-FR", label: "Redshirt Freshman" },
  { code: "SO", label: "Sophomore" },
  { code: "RS-SO", label: "Redshirt Sophomore" },
  { code: "JR", label: "Junior" },
  { code: "RS-JR", label: "Redshirt Junior" },
  { code: "SR", label: "Senior" },
  { code: "RS-SR", label: "Redshirt Senior" },
  { code: "GR", label: "Graduate Student" },
] as const;
export type PlayerClassCode = (typeof PLAYER_CLASSES)[number]["code"];
export const PLAYER_CLASS_CODES = PLAYER_CLASSES.map(
  (playerClass) => playerClass.code,
) as readonly PlayerClassCode[];

/** Seasons a player has been in college by the class they enter with: a JR has played three. */
const SEASONS_BY_CLASS: Record<PlayerClassCode, number> = {
  FR: 1,
  "RS-FR": 2,
  SO: 2,
  "RS-SO": 3,
  JR: 3,
  "RS-JR": 4,
  SR: 4,
  "RS-SR": 5,
  GR: 5,
};

/**
 * Our best guess at a transfer's first season at the school they're leaving,
 * when nobody typed it: a junior entering the 2027 cycle arrived for 2024.
 * Without a class, the season before the cycle.
 */
export function guessOriginStartYear(
  cycleYear: number,
  classAtEntry: string | null | undefined,
): number {
  const seasons = SEASONS_BY_CLASS[classAtEntry as PlayerClassCode] ?? 1;
  return cycleYear - seasons;
}

export function playerClassLabel(code: string): string | null {
  return (
    PLAYER_CLASSES.find((playerClass) => playerClass.code === code)?.label ??
    null
  );
}

export interface PlayerPosition {
  code: string;
  label: string;
}

/**
 * Positions by sport slug (`sports.slug`). Validated in code rather than by a
 * check constraint because the valid set depends on the sport.
 */
export const POSITIONS_BY_SPORT: Record<string, readonly PlayerPosition[]> = {
  // Our codes plus every code ESPN uses, so an ESPN profile always fits.
  football: [
    { code: "QB", label: "Quarterback" },
    { code: "RB", label: "Running Back" },
    { code: "FB", label: "Fullback" },
    { code: "WR", label: "Wide Receiver" },
    { code: "TE", label: "Tight End" },
    { code: "OL", label: "Offensive Line" },
    { code: "OT", label: "Offensive Tackle" },
    { code: "G", label: "Guard" },
    { code: "C", label: "Center" },
    { code: "IOL", label: "Interior Offensive Line" },
    { code: "DL", label: "Defensive Line" },
    { code: "DE", label: "Defensive End" },
    { code: "DT", label: "Defensive Tackle" },
    { code: "NT", label: "Nose Tackle" },
    { code: "EDGE", label: "Edge" },
    { code: "LB", label: "Linebacker" },
    { code: "OLB", label: "Outside Linebacker" },
    { code: "ILB", label: "Inside Linebacker" },
    { code: "MLB", label: "Middle Linebacker" },
    { code: "DB", label: "Defensive Back" },
    { code: "CB", label: "Cornerback" },
    { code: "S", label: "Safety" },
    { code: "ATH", label: "Athlete" },
    { code: "K", label: "Kicker" },
    { code: "P", label: "Punter" },
    { code: "LS", label: "Long Snapper" },
  ],
  "mens-basketball": [
    { code: "PG", label: "Point Guard" },
    { code: "SG", label: "Shooting Guard" },
    { code: "CG", label: "Combo Guard" },
    { code: "G", label: "Guard" },
    { code: "SF", label: "Small Forward" },
    { code: "PF", label: "Power Forward" },
    { code: "F", label: "Forward" },
    { code: "C", label: "Center" },
  ],
  "womens-basketball": [
    { code: "PG", label: "Point Guard" },
    { code: "SG", label: "Shooting Guard" },
    { code: "CG", label: "Combo Guard" },
    { code: "G", label: "Guard" },
    { code: "SF", label: "Small Forward" },
    { code: "PF", label: "Power Forward" },
    { code: "F", label: "Forward" },
    { code: "C", label: "Center" },
  ],
};

/** Sports the tracker serves. Adding one is this list plus its positions. */
export const PORTAL_SPORT_SLUGS = Object.keys(POSITIONS_BY_SPORT);

export function isValidPosition(sportSlug: string, code: string): boolean {
  return (
    POSITIONS_BY_SPORT[sportSlug]?.some((position) => position.code === code) ??
    false
  );
}

/** Other spellings of a position we have: one position, one filter. */
const POSITION_ALIASES: Record<string, Record<string, string>> = {
  football: { PK: "K", OG: "G", SAF: "S" },
};

/**
 * A position code from another source as one of ours for the sport, or ""
 * when we can't tell, so a form never starts with a code that won't save.
 */
export function normalizePosition(sportSlug: string, code: string): string {
  const upper = code.trim().toUpperCase();
  if (!upper) return "";
  if (isValidPosition(sportSlug, upper)) return upper;
  const alias = POSITION_ALIASES[sportSlug]?.[upper];
  return alias && isValidPosition(sportSlug, alias) ? alias : "";
}

/** First player id. Keeps `/players/<name>-<id>` from starting at 1. */
export const FIRST_PLAYER_ID = 100_000;

/**
 * Public player ids we keep, for matching (an ESPN id survives a transfer, so
 * it catches duplicates that names miss). Never the NCAA Eligibility Center
 * ID: that's the athlete's account number, not a public profile id.
 */
export const PLAYER_ID_PROVIDERS = ["espn", "ncaa"] as const;
export type PlayerIdProvider = (typeof PLAYER_ID_PROVIDERS)[number];

export const PLAYER_ID_PROVIDER_LABELS: Record<PlayerIdProvider, string> = {
  espn: "ESPN",
  ncaa: "NCAA stats",
};

/** What a film link is. Shown as a pill on the player page. */
export const FILM_KINDS = ["highlights", "game", "interview", "other"] as const;
export type FilmKind = (typeof FILM_KINDS)[number];

export const FILM_KIND_LABELS: Record<FilmKind, string> = {
  highlights: "Highlights",
  game: "Full game",
  interview: "Interview",
  other: "Video",
};

/**
 * Sites we link film on. We link out and never embed or host it, so a host
 * outside this list is refused rather than shown as a bare link.
 */
export const FILM_SITES = [
  "hudl",
  "youtube",
  "x",
  "instagram",
  "maxpreps",
  "vimeo",
] as const;
export type FilmSite = (typeof FILM_SITES)[number];

export const FILM_SITE_LABELS: Record<FilmSite, string> = {
  hudl: "Hudl",
  youtube: "YouTube",
  x: "X",
  instagram: "Instagram",
  maxpreps: "MaxPreps",
  vimeo: "Vimeo",
};

/** Most film links one player keeps in one sport. */
export const MAX_FILM_PER_SPORT = 12;
