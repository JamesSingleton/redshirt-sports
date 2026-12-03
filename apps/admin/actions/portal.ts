"use server";

import { auth } from "@redshirt-sports/auth/server";
import {
  type EspnPlayerProfile,
  espnPlayerProfile,
  fetchEspnAthlete,
  parseEspnPlayerUrl,
} from "@redshirt-sports/clients/espn";
import {
  EVENT_SOURCE_TYPES,
  FILM_KINDS,
  isInterestEventType,
  isVisitEventType,
  PLAYER_CLASS_CODES,
  PLAYER_ID_PROVIDERS,
  PLAYER_SUBMISSION_STATUSES,
  parseFilmUrl,
  parsePlayerExternalId,
  RECRUITMENT_EVENT_TYPES,
  rankDuplicates,
  VISIT_TYPES,
} from "@redshirt-sports/db/portal";
import {
  acceptFilmSubmission,
  addPlayerExternalId,
  addPlayerFilm,
  createHighSchool,
  createPortalPlayer,
  dismissDuplicate,
  dropStagedRecruitment,
  enterStagedRecruitment,
  expirePendingPortalPushes,
  findSimilarPlayers,
  getPlayerSubmission,
  getPortalPendingSummary,
  getPortalPlayer,
  listDuplicateCandidates,
  listHighSchools,
  listPlayerExternalIds,
  listPlayerSubmissions,
  listPortalPlayers,
  listPortalSports,
  listStagedRecruitments,
  matchEspnIds,
  mergeHighSchools,
  mergePlayers,
  openRecruitment,
  PortalWriteError,
  previewMerge,
  previewMergeIdConflicts,
  pushPortal,
  recordRecruitmentEvent,
  recordRecruitmentEvents,
  removePlayerExternalId,
  removePlayerFilm,
  resolvePortalActor,
  reviewPlayerSubmission,
  searchHighSchools,
  searchPortalSchools,
  setPlayerHidden,
  updateEnrollmentStartYear,
  updateHighSchool,
  updatePlayerBio,
  updatePlayerSport,
  updateRecruitmentDetails,
  voidRecruitmentEvent,
} from "@redshirt-sports/db/queries";
import { urlFor } from "@redshirt-sports/sanity/client";
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { deskArea, requireArea } from "@/lib/access";
import { expireWebPortalTags } from "@/lib/revalidate-web-portal";

export type PortalActionResult = {
  ok: boolean;
  message: string;
  /** Set when the action created or touched a player. */
  playerId?: number;
};

// ---------- Input schemas ----------

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => value || null);

const nameField = z.string().trim().min(1, "Required.").max(80);

const schoolSchema = z
  .object({
    schoolId: z.string().trim().min(1).optional().nullable(),
    schoolName: optionalText(120),
  })
  .refine((school) => school.schoolId || school.schoolName, {
    message: "Pick a school, or type its name if it isn't listed.",
  });

/** An optional https link; blank means none. */
const httpsUrl = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => value || null)
    .refine((value) => value === null || /^https:\/\/\S+$/.test(value), {
      message: `${label} must start with https://`,
    });

const sourceSchema = z.object({
  sourceType: z.enum(EVENT_SOURCE_TYPES).optional().nullable(),
  sourceUrl: httpsUrl(500, "Source link"),
  sourceNote: optionalText(500),
});

/** An event can't be dated more than a day ahead: catches a mistyped year. */
const occurredAt = z.coerce
  .date()
  .refine((date) => date.getTime() <= Date.now() + 86_400_000, {
    message: "That date is in the future.",
  });

/** Blank means "not known"; anything typed must be a whole number in range. */
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === "" || value === undefined ? null : value),
    z.coerce.number().int().min(min).max(max).nullable(),
  );

const attributesSchema = z.object({
  position: optionalText(8),
  heightIn: optionalInt(48, 96),
  weightLb: optionalInt(80, 500),
});

/** The sport card also sets the number; a portal entry doesn't touch it. */
const sportAttributesSchema = attributesSchema.extend({
  jerseyNumber: optionalInt(0, 99),
});

const filmSchema = z.object({
  playerSportId: z.coerce.number().int().positive(),
  url: httpsUrl(500, "Film link").refine((value) => value !== null, {
    message: "Paste the film link.",
  }),
  title: z.string().trim().min(1, "Give the film a title.").max(120),
  kind: z.enum(FILM_KINDS),
  postedOn: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((value) => value || null)
    .refine((value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value), {
      message: "Use a full date.",
    })
    .refine(
      (value) => value === null || Date.parse(value) <= Date.now() + 86_400_000,
      { message: "That date is in the future." },
    ),
});

const transferEntrySchema = sourceSchema.extend({
  kind: z.literal("transfer"),
  sportId: z.string().min(1, "Pick a sport."),
  cycleYear: z.coerce.number().int().min(2000).max(2100),
  origin: schoolSchema,
  enteredAt: occurredAt,
  classAtEntry: z.enum(PLAYER_CLASS_CODES).optional().nullable(),
  eligibilityYears: optionalInt(0, 6),
  isGradTransfer: z.boolean().optional(),
  /** First season at the school they're leaving; blank guesses from their class. */
  originStartYear: optionalInt(1990, 2100).transform(
    (value) => value ?? undefined,
  ),
  attributes: attributesSchema.optional(),
  /** Announced, window not open yet: Announced on the site until marked entered. */
  staged: z.boolean().optional(),
});

/** A high school recruit: their class year instead of a school they're leaving. */
const highSchoolEntrySchema = sourceSchema.extend({
  kind: z.literal("high_school"),
  sportId: z.string().min(1, "Pick a sport."),
  cycleYear: z.coerce
    .number({ message: "Enter their class year." })
    .int()
    .min(2000, "Enter their class year.")
    .max(2100, "Enter their class year."),
  enteredAt: occurredAt,
  attributes: attributesSchema.optional(),
});

/** An entry without a kind is a transfer, as every entry was before high school recruits. */
const entrySchema = z.preprocess(
  (value) =>
    value && typeof value === "object" && !("kind" in value)
      ? { ...value, kind: "transfer" }
      : value,
  z.discriminatedUnion("kind", [transferEntrySchema, highSchoolEntrySchema]),
);

const bioSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  suffix: optionalText(10),
  hometownCity: optionalText(80),
  hometownState: optionalText(40),
  /** A school on the list; wins over a typed name. */
  highSchoolId: optionalInt(1, Number.MAX_SAFE_INTEGER),
  highSchoolName: optionalText(120),
  hsGradYear: optionalInt(1990, 2100),
});

const highSchoolSchema = z.object({
  name: z.string().trim().min(1, "Required.").max(120),
  city: optionalText(80),
  state: optionalText(40),
});

const playerId = z.coerce.number().int().positive();

const moveSchema = sourceSchema
  .extend({
    recruitmentId: z.coerce.number().int().positive(),
    type: z.enum(RECRUITMENT_EVENT_TYPES).exclude(["announced", "entered"]),
    occurredAt: z.coerce.date(),
    school: schoolSchema.optional().nullable(),
    recruiterName: optionalText(80),
    visitType: z.enum(VISIT_TYPES).optional().nullable(),
  })
  .superRefine((move, context) => {
    if (move.recruiterName && !isInterestEventType(move.type)) {
      context.addIssue({
        code: "custom",
        path: ["recruiterName"],
        message: "Only an offer, contact, or visit names a recruiter.",
      });
    }
    if (move.type === "coach_visit" && !move.recruiterName) {
      context.addIssue({
        code: "custom",
        path: ["recruiterName"],
        message: "Name the coach who visited.",
      });
    }
    if (move.visitType && !isVisitEventType(move.type)) {
      context.addIssue({
        code: "custom",
        path: ["visitType"],
        message: "Only a campus visit is official or unofficial.",
      });
    }
    // A scheduled visit is the one move that's dated ahead (up to a year);
    // anything else more than a day out is a mistyped year.
    const ahead = move.type === "visit_scheduled" ? 366 : 1;
    if (move.occurredAt.getTime() > Date.now() + ahead * 86_400_000) {
      context.addIssue({
        code: "custom",
        path: ["occurredAt"],
        message:
          move.type === "visit_scheduled"
            ? "That visit is more than a year away."
            : "That date is in the future.",
      });
    }
  });

const positiveId = z.coerce.number().int().positive();

/** A pasted ESPN or stats.ncaa.org profile link, or the number in it. */
const externalIdSchema = z
  .object({ provider: z.enum(PLAYER_ID_PROVIDERS), value: z.string().max(300) })
  .transform(({ provider, value }, context) => {
    const externalId = parsePlayerExternalId(provider, value);
    if (!externalId) {
      context.addIssue({
        code: "custom",
        message:
          provider === "espn"
            ? "Paste the player's espn.com page link, or the number after /id/."
            : "Paste the player's stats.ncaa.org page link, or the number after /players/.",
      });
      return z.NEVER;
    }
    return { provider, externalId };
  });

// ---------- Helpers ----------

async function actorId() {
  const { userId } = await auth();
  return resolvePortalActor(userId);
}

function invalid(error: z.ZodError): PortalActionResult {
  const issue = error.issues[0];
  const field = issue?.path.join(".");
  return {
    ok: false,
    message: issue
      ? `${field ? `${field}: ` : ""}${issue.message}`
      : "Check the form.",
  };
}

/** Turn a refused write into a message the admin can act on. */
function failure(error: unknown): PortalActionResult {
  if (error instanceof PortalWriteError) {
    return { ok: false, message: error.message };
  }
  const code = (error as { cause?: { code?: string } })?.cause?.code;
  if (code === "23505") {
    return {
      ok: false,
      message:
        "That already exists: a live offer from this school, or an open portal entry.",
    };
  }
  Sentry.captureException(error, { tags: { area: "portal-admin" } });
  return { ok: false, message: "Couldn't save. The error was reported." };
}

function refresh(id?: number) {
  for (const desk of ["/portal", "/recruiting"]) {
    revalidatePath(desk);
    if (id) revalidatePath(`${desk}/players/${id}`);
  }
  revalidatePath("/portal/staged");
}

// ---------- Reads ----------

export async function getPortalDesk(input: {
  pendingOnly?: boolean;
  beforeId?: number;
  kind?: "transfer" | "high_school";
}) {
  if (input.kind) await requireArea(deskArea(input.kind));
  else await requireArea("portal", "recruiting");
  const [sports, pending, players] = await Promise.all([
    listPortalSports(),
    getPortalPendingSummary(),
    listPortalPlayers({
      pendingOnly: input.pendingOnly,
      beforeId: input.beforeId,
      kind: input.kind,
    }),
  ]);
  return { sports, pending, players };
}

export type PortalDesk = Awaited<ReturnType<typeof getPortalDesk>>;

/** Saves waiting for Push to site, for the home page. */
export async function getPortalPending() {
  await requireArea("portal", "recruiting");
  return getPortalPendingSummary();
}

export async function getPortalPlayerPage(id: number) {
  await requireArea("portal", "recruiting");
  const [player, sports, pending, externalIds] = await Promise.all([
    getPortalPlayer(id),
    listPortalSports(),
    getPortalPendingSummary(),
    listPlayerExternalIds(id),
  ]);
  return player ? { player, sports, pending, externalIds } : null;
}

export type PortalPlayerPage = NonNullable<
  Awaited<ReturnType<typeof getPortalPlayerPage>>
>;

/** Existing players whose names look like this one, shown before creating a new one. */
const duplicateContextSchema = z
  .object({
    sportId: z.string().max(64).nullish(),
    schoolId: z.string().max(64).nullish(),
    hsGradYear: z.coerce
      .number()
      .int()
      .min(1990)
      .max(2100)
      .nullish()
      .catch(null),
  })
  .catch({});

/**
 * Players already on file who may be the one being entered, likely first.
 * `context` (sport, origin school, high-school class) tells namesakes apart.
 */
export async function findPortalDuplicates(name: string, context?: unknown) {
  await requireArea("portal", "recruiting");
  const matches = await findSimilarPlayers(name.slice(0, 200), { limit: 20 });
  return rankDuplicates(matches, duplicateContextSchema.parse(context ?? {}));
}

export type EspnPrefill =
  | { ok: false; message: string }
  | {
      ok: true;
      profile: EspnPlayerProfile;
      sportSlug: string;
      /** Our school for the player's ESPN team; null when ESPN's team isn't mapped. */
      school: { id: string; name: string | null } | null;
      /** The player already on file with this ESPN id. */
      existingPlayer: {
        id: number;
        firstName: string;
        lastName: string;
      } | null;
    };

/** A new player's details from their ESPN profile link. */
export async function prefillFromEspn(url: string): Promise<EspnPrefill> {
  await requireArea("portal", "recruiting");
  const parsed = parseEspnPlayerUrl(String(url ?? ""));
  if (!parsed) {
    return {
      ok: false,
      message:
        "Paste an ESPN college player link, like espn.com/college-football/player/_/id/…",
    };
  }
  try {
    const profile = espnPlayerProfile(
      await fetchEspnAthlete(parsed.sport, parsed.id),
    );
    const { existingPlayer, school } = await matchEspnIds({
      espnPlayerId: profile.espnId,
      espnTeamId: profile.espnTeamId,
    });
    return {
      ok: true,
      profile,
      sportSlug: parsed.sport,
      school,
      existingPlayer: existingPlayer
        ? {
            id: existingPlayer.mergedIntoId ?? existingPlayer.id,
            firstName: existingPlayer.firstName,
            lastName: existingPlayer.lastName,
          }
        : null,
    };
  } catch (error) {
    Sentry.captureException(error);
    return {
      ok: false,
      message: "ESPN didn't return that player. Check the link.",
    };
  }
}

export async function findPortalSchools(query: string) {
  await requireArea("portal", "recruiting");
  const schools = await searchPortalSchools(query.slice(0, 80));
  return schools.map(({ image, ...school }) => ({
    ...school,
    logoUrl: schoolLogoUrl(image),
  }));
}

/** A small square logo for a school's Sanity image, or null. */
function schoolLogoUrl(image: unknown) {
  const ref = (image as { asset?: { _ref?: unknown } } | null)?.asset?._ref;
  if (typeof ref !== "string") return null;
  try {
    return urlFor(image as Parameters<typeof urlFor>[0])
      .width(40)
      .height(40)
      .fit("max")
      .url();
  } catch {
    return null;
  }
}

/** High schools on the list matching what was typed, for the bio picker. */
export async function findHighSchools(query: string) {
  await requireArea("portal", "recruiting");
  return searchHighSchools(query.slice(0, 80));
}

/** The High schools page: the list (or a search of it) and what's waiting to push. */
export async function getHighSchoolsPage(query?: string) {
  await requireArea("portal", "recruiting");
  const [schools, pending] = await Promise.all([
    listHighSchools({ query: query?.slice(0, 80) }),
    getPortalPendingSummary(),
  ]);
  return { schools, pending };
}

export type HighSchoolsPage = Awaited<ReturnType<typeof getHighSchoolsPage>>;

// ---------- Writes ----------

export async function createPortalPlayerAction(input: {
  bio: unknown;
  entry: unknown | null;
  /** Similar players the admin confirmed are different people. */
  notDuplicateOf?: unknown;
  /** The public submission this player was entered from, to mark it accepted. */
  submissionId?: unknown;
  /** The ESPN id the form was filled from, recorded on the new player. */
  espnId?: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const espnId = z
    .string()
    .regex(/^\d{1,12}$/)
    .nullish()
    .safeParse(input.espnId);
  if (!espnId.success) return invalid(espnId.error);
  const bio = bioSchema.safeParse(input.bio);
  if (!bio.success) return invalid(bio.error);
  const entry =
    input.entry === null ? null : entrySchema.safeParse(input.entry);
  if (entry && !entry.success) return invalid(entry.error);
  // Each desk adds only its own kind of entry; submissions are the portal's.
  if (entry) await requireArea(deskArea(entry.data.kind));
  const notDuplicateOf = z
    .array(playerId)
    .max(20)
    .default([])
    .safeParse(input.notDuplicateOf);
  if (!notDuplicateOf.success) return invalid(notDuplicateOf.error);
  const submissionId = positiveId
    .optional()
    .nullable()
    .safeParse(input.submissionId);
  if (!submissionId.success) return invalid(submissionId.error);
  if (submissionId.data) await requireArea("portal");
  try {
    const actorUserId = await actorId();
    if (espnId.data) {
      const { existingPlayer } = await matchEspnIds({
        espnPlayerId: espnId.data,
        espnTeamId: null,
      });
      if (existingPlayer) {
        return {
          ok: false,
          message: `This ESPN player is already on file as ${existingPlayer.firstName} ${existingPlayer.lastName} (#${existingPlayer.mergedIntoId ?? existingPlayer.id}).`,
        };
      }
    }
    const player = await createPortalPlayer({
      notDuplicateOf: notDuplicateOf.data,
      ...bio.data,
      actorUserId,
      entry: entry?.data ?? null,
    });
    if (espnId.data) {
      await addPlayerExternalId({
        playerId: player.id,
        provider: "espn",
        externalId: espnId.data,
        actorUserId,
      });
    }
    if (submissionId.data) {
      await reviewPlayerSubmission({
        id: submissionId.data,
        status: "accepted",
        matchedPlayerId: player.id,
        reviewerUserId: actorUserId,
      });
      revalidatePath("/portal/submissions");
    }
    refresh(player.id);
    return { ok: true, message: "Player saved.", playerId: player.id };
  } catch (error) {
    return failure(error);
  }
}

export async function enterPortal(input: {
  playerId: unknown;
  entry: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const entry = entrySchema.safeParse(input.entry);
  if (!entry.success) return invalid(entry.error);
  await requireArea(deskArea(entry.data.kind));
  try {
    await openRecruitment({
      ...entry.data,
      playerId: id.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return {
      ok: true,
      message:
        entry.data.kind === "transfer" && entry.data.staged
          ? "Staged. They show as Announced until you mark them entered."
          : "Entered the portal.",
      playerId: id.data,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function recordPortalMove(input: {
  playerId: unknown;
  move: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const move = moveSchema.safeParse(input.move);
  if (!move.success) return invalid(move.error);
  try {
    await recordRecruitmentEvent({
      ...move.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return { ok: true, message: "Saved.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Several moves on one portal entry in one save, all or none: offers from
 * three schools on the same day, say.
 */
export async function recordPortalMoves(input: {
  playerId: unknown;
  moves: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const moves = z.array(moveSchema).min(1).max(12).safeParse(input.moves);
  if (!moves.success) return invalid(moves.error);
  try {
    const actorUserId = await actorId();
    await recordRecruitmentEvents(
      moves.data.map((move) => ({ ...move, actorUserId })),
    );
    refresh(id.data);
    const count = moves.data.length;
    return {
      ok: true,
      message: count === 1 ? "Saved." : `Saved ${count} moves.`,
      playerId: id.data,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function voidPortalMove(input: {
  playerId: unknown;
  eventId: unknown;
  reason: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  const eventId = z.coerce.number().int().positive().safeParse(input.eventId);
  const reason = optionalText(200).safeParse(input.reason);
  if (!id.success) return invalid(id.error);
  if (!eventId.success) return invalid(eventId.error);
  if (!reason.success) return invalid(reason.error);
  try {
    await voidRecruitmentEvent({
      eventId: eventId.data,
      reason: reason.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return { ok: true, message: "Undone.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

export async function savePlayerBio(input: {
  playerId: unknown;
  bio: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const bio = bioSchema.safeParse(input.bio);
  if (!bio.success) return invalid(bio.error);
  try {
    await updatePlayerBio({
      ...bio.data,
      playerId: id.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return { ok: true, message: "Saved.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

// ---------- High schools ----------

export type HighSchoolActionResult = PortalActionResult & {
  school?: {
    id: number;
    name: string;
    city: string | null;
    state: string | null;
  };
};

function refreshHighSchools() {
  for (const desk of ["/portal", "/recruiting"]) {
    revalidatePath(`${desk}/high-schools`);
    // A rename or merge changes names on player pages.
    revalidatePath(desk, "layout");
  }
}

export async function createHighSchoolAction(
  input: unknown,
): Promise<HighSchoolActionResult> {
  await requireArea("portal", "recruiting");
  const parsed = highSchoolSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const school = await createHighSchool(parsed.data);
    refreshHighSchools();
    return { ok: true, message: `Added ${school.name}.`, school };
  } catch (error) {
    return failure(error);
  }
}

export async function saveHighSchool(input: {
  id: unknown;
  school: unknown;
}): Promise<HighSchoolActionResult> {
  await requireArea("portal", "recruiting");
  const id = positiveId.safeParse(input.id);
  if (!id.success) return invalid(id.error);
  const parsed = highSchoolSchema.safeParse(input.school);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { players, ...school } = await updateHighSchool({
      ...parsed.data,
      id: id.data,
      actorUserId: await actorId(),
    });
    refreshHighSchools();
    return {
      ok: true,
      message:
        players > 0
          ? `Saved. ${players} player${players === 1 ? "" : "s"} updated; push to publish.`
          : "Saved.",
      school,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function mergeHighSchoolsAction(input: {
  fromId: unknown;
  intoId: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const fromId = positiveId.safeParse(input.fromId);
  if (!fromId.success) return invalid(fromId.error);
  const intoId = positiveId.safeParse(input.intoId);
  if (!intoId.success) return invalid(intoId.error);
  try {
    const merged = await mergeHighSchools({
      fromId: fromId.data,
      intoId: intoId.data,
      actorUserId: await actorId(),
    });
    refreshHighSchools();
    return {
      ok: true,
      message: `Merged into ${merged.name}. ${merged.moved} player${merged.moved === 1 ? "" : "s"} moved.`,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function savePlayerSport(input: {
  playerId: unknown;
  sportId: unknown;
  attributes: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const sportId = z.string().min(1).safeParse(input.sportId);
  if (!sportId.success) return invalid(sportId.error);
  const attributes = sportAttributesSchema.safeParse(input.attributes);
  if (!attributes.success) return invalid(attributes.error);
  try {
    await updatePlayerSport({
      playerId: id.data,
      sportId: sportId.data,
      attributes: attributes.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return { ok: true, message: "Saved.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

/** Class, years left, and grad transfer on a transfer entry, after it was saved. */
export async function saveRecruitmentDetails(input: {
  playerId: unknown;
  details: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const details = z
    .object({
      recruitmentId: z.coerce.number().int().positive(),
      classAtEntry: z
        .enum(PLAYER_CLASS_CODES)
        .optional()
        .nullable()
        .or(z.literal("").transform(() => null))
        .transform((value) => value ?? null),
      eligibilityYears: optionalInt(0, 6),
      isGradTransfer: z.boolean(),
    })
    .safeParse(input.details);
  if (!details.success) return invalid(details.error);
  try {
    await updateRecruitmentDetails({
      ...details.data,
      playerId: id.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return { ok: true, message: "Saved.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

/** Correct the first season at a school in the player's career. */
export async function saveEnrollmentStartYear(input: {
  playerId: unknown;
  enrollmentId: unknown;
  startYear: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const enrollmentId = z.coerce
    .number()
    .int()
    .positive()
    .safeParse(input.enrollmentId);
  if (!enrollmentId.success) return invalid(enrollmentId.error);
  const startYear = z.coerce
    .number({ message: "Enter a year." })
    .int()
    .min(1990, "Enter a year.")
    .max(2100, "Enter a year.")
    .safeParse(input.startYear);
  if (!startYear.success) return invalid(startYear.error);
  try {
    await updateEnrollmentStartYear({
      playerId: id.data,
      enrollmentId: enrollmentId.data,
      startYear: startYear.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return { ok: true, message: "Saved.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Take a player off the site now (they or a parent asked), or put them back.
 * Hiding doesn't wait for a push; showing them again does.
 */
export async function setPlayerHiddenAction(input: {
  playerId: unknown;
  hidden: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const hidden = z.boolean().safeParse(input.hidden);
  if (!hidden.success) return invalid(hidden.error);
  try {
    await setPlayerHidden({
      playerId: id.data,
      hidden: hidden.data,
      actorUserId: await actorId(),
    });
  } catch (error) {
    return failure(error);
  }
  refresh(id.data);
  if (!hidden.data) {
    return {
      ok: true,
      message: "Shown again. They're back on the site at the next push.",
      playerId: id.data,
    };
  }
  const expiry = await expirePendingPortalPushes(expireWebPortalTags);
  if (expiry.failed.length > 0) {
    for (const failed of expiry.failed) {
      Sentry.captureMessage(
        `Portal push ${failed.pushId} cache expiry failed: ${failed.error}`,
        "warning",
      );
    }
    return {
      ok: true,
      message: `Hidden. The site didn't refresh yet (${expiry.failed[0]!.error}); tonight's job will retry.`,
      playerId: id.data,
    };
  }
  return {
    ok: true,
    message: "Hidden. They're off the site.",
    playerId: id.data,
  };
}

/**
 * Publish every pending change, then refresh the public site's cache. A failed
 * refresh still counts as pushed: the data is live in the published tables and
 * the nightly job retries the refresh.
 */
export async function pushPortalToSite(): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  let pushed: Awaited<ReturnType<typeof pushPortal>>;
  try {
    pushed = await pushPortal({
      trigger: "admin",
      actorUserId: await actorId(),
    });
  } catch (error) {
    Sentry.captureException(error, { tags: { area: "portal-push" } });
    return {
      ok: false,
      message:
        "Push failed and nothing was published. Try again in a minute; the error was reported.",
    };
  }

  const expiry = await expirePendingPortalPushes(expireWebPortalTags);
  refresh();
  const count = pushed?.playerCount ?? 0;
  const published =
    pushed === null
      ? "Nothing was waiting to publish."
      : `Published ${count} player${count === 1 ? "" : "s"}.`;
  if (expiry.failed.length > 0) {
    for (const failure of expiry.failed) {
      Sentry.captureMessage(
        `Portal push ${failure.pushId} cache expiry failed: ${failure.error}`,
        "warning",
      );
    }
    return {
      ok: true,
      message: `${published} The site didn't refresh yet (${expiry.failed[0]!.error}); tonight's job will retry.`,
    };
  }
  return { ok: true, message: published };
}

// ---------- Staged entries ----------

/** Players who announced before the window opened, for the Staged page. */
export async function getStagedPortal() {
  await requireArea("portal");
  const [staged, pending] = await Promise.all([
    listStagedRecruitments(),
    getPortalPendingSummary(),
  ]);
  return { staged, pending };
}

export type StagedPortal = Awaited<ReturnType<typeof getStagedPortal>>;

const enterStagedSchema = z.object({
  /** Each player's own source: usually their "I'm in" post. */
  entries: z
    .array(sourceSchema.extend({ recruitmentId: positiveId }))
    .min(1, "Pick at least one player.")
    .max(200),
  occurredAt,
  /** Push to the site straight after, instead of waiting for Push to site. */
  push: z.boolean().optional(),
});

/**
 * Staged players are officially in. Each is its own save, so one that can't
 * be entered (already entered from their page, say) doesn't hold up the rest.
 */
export async function enterStagedPlayers(
  input: unknown,
): Promise<PortalActionResult & { entered?: number[] }> {
  await requireArea("portal");
  const parsed = enterStagedSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { entries, occurredAt, push } = parsed.data;
  const actorUserId = await actorId();
  const entered: number[] = [];
  const failed: string[] = [];
  const seen = new Set<number>();
  for (const entry of entries) {
    if (seen.has(entry.recruitmentId)) continue;
    seen.add(entry.recruitmentId);
    try {
      await enterStagedRecruitment({ ...entry, occurredAt, actorUserId });
      entered.push(entry.recruitmentId);
    } catch (error) {
      failed.push(failure(error).message);
    }
  }
  refresh();

  const count = entered.length;
  let message = `Entered ${count} player${count === 1 ? "" : "s"}.`;
  if (failed.length > 0) {
    message += ` ${failed.length} couldn't be: ${failed[0]}`;
  }
  if (push && count > 0) {
    const pushed = await pushPortalToSite();
    message += ` ${pushed.message}`;
  } else if (count > 0) {
    message += " Push to put them on the site.";
  }
  return { ok: count > 0, message, entered };
}

/** A staged player changed their mind: their entry closes without ever going public. */
export async function dropStagedPlayer(input: {
  recruitmentId: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal");
  const recruitmentId = positiveId.safeParse(input.recruitmentId);
  if (!recruitmentId.success) return invalid(recruitmentId.error);
  try {
    await dropStagedRecruitment({
      recruitmentId: recruitmentId.data,
      occurredAt: new Date(),
      sourceNote: "Staged, never entered",
      actorUserId: await actorId(),
    });
    refresh();
    return {
      ok: true,
      message: "Removed from staged. Nothing was published.",
    };
  } catch (error) {
    return failure(error);
  }
}

// ---------- Public ids (ESPN, NCAA stats) ----------

/** Internal only: used to match players, never shown on the site. */
export async function addPlayerExternalIdAction(input: {
  playerId: unknown;
  provider: unknown;
  value: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const parsed = externalIdSchema.safeParse({
    provider: input.provider,
    value: input.value,
  });
  if (!parsed.success) return invalid(parsed.error);
  try {
    await addPlayerExternalId({
      ...parsed.data,
      playerId: id.data,
      actorUserId: await actorId(),
    });
    revalidatePath(`/portal/players/${id.data}`);
    return { ok: true, message: "Id added.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

export async function removePlayerExternalIdAction(input: {
  playerId: unknown;
  id: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const player = playerId.safeParse(input.playerId);
  if (!player.success) return invalid(player.error);
  const id = positiveId.safeParse(input.id);
  if (!id.success) return invalid(id.error);
  try {
    await removePlayerExternalId({
      playerId: player.data,
      id: id.data,
      actorUserId: await actorId(),
    });
    revalidatePath(`/portal/players/${player.data}`);
    return { ok: true, message: "Id removed.", playerId: player.data };
  } catch (error) {
    return failure(error);
  }
}

// ---------- Film ----------

/** A link to a player's film on Hudl, YouTube, and so on. Published. */
export async function addPlayerFilmAction(input: {
  playerId: unknown;
  film: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const id = playerId.safeParse(input.playerId);
  if (!id.success) return invalid(id.error);
  const film = filmSchema.safeParse(input.film);
  if (!film.success) return invalid(film.error);
  const parsed = parseFilmUrl(film.data.url ?? "");
  if (!parsed.ok) return { ok: false, message: parsed.error };
  try {
    await addPlayerFilm({
      ...film.data,
      url: parsed.url,
      playerId: id.data,
      actorUserId: await actorId(),
    });
    refresh(id.data);
    return { ok: true, message: "Film added.", playerId: id.data };
  } catch (error) {
    return failure(error);
  }
}

export async function removePlayerFilmAction(input: {
  playerId: unknown;
  id: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal", "recruiting");
  const player = playerId.safeParse(input.playerId);
  if (!player.success) return invalid(player.error);
  const id = positiveId.safeParse(input.id);
  if (!id.success) return invalid(id.error);
  try {
    await removePlayerFilm({
      playerId: player.data,
      id: id.data,
      actorUserId: await actorId(),
    });
    refresh(player.data);
    return { ok: true, message: "Film removed.", playerId: player.data };
  } catch (error) {
    return failure(error);
  }
}

// ---------- Duplicates ----------

const pairSchema = z
  .tuple([playerId, playerId])
  .refine(([a, b]) => a !== b, { message: "Pick two different players." });

/** Likely duplicates among recently added players, with a card for each player. */
export async function getDuplicateQueue() {
  await requireArea("portal");
  const pairs = await listDuplicateCandidates();
  const ids = [
    ...new Set(pairs.flatMap((pair) => [pair.playerAId, pair.playerBId])),
  ];
  const players = await listPortalPlayers({ ids, limit: ids.length });
  const byId = new Map(players.map((player) => [player.id, player]));
  return pairs.flatMap((pair) => {
    const a = byId.get(pair.playerAId);
    const b = byId.get(pair.playerBId);
    return a && b ? [{ ...pair, a, b }] : [];
  });
}

export type DuplicateQueue = Awaited<ReturnType<typeof getDuplicateQueue>>;

/** Two players side by side, and what merging either way would do. */
export async function getMergeComparison(aId: number, bId: number) {
  await requireArea("portal");
  const [a, b] = await Promise.all([
    getPortalPlayer(aId),
    getPortalPlayer(bId),
  ]);
  if (!a || !b || a.id === b.id) return null;
  const [keepA, keepB, idConflicts] = await Promise.all([
    previewMerge(a.id, b.id),
    previewMerge(b.id, a.id),
    // The same either way round: a provider where each has a different id.
    previewMergeIdConflicts(a.id, b.id),
  ]);
  return { a, b, keepA, keepB, idConflicts };
}

export type MergeComparison = NonNullable<
  Awaited<ReturnType<typeof getMergeComparison>>
>;

export async function dismissPortalDuplicate(input: {
  playerIds: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal");
  const pair = pairSchema.safeParse(input.playerIds);
  if (!pair.success) return invalid(pair.error);
  try {
    await dismissDuplicate({
      playerIds: pair.data,
      actorUserId: await actorId(),
    });
    revalidatePath("/portal/duplicates");
    return { ok: true, message: "Marked as different people." };
  } catch (error) {
    return failure(error);
  }
}

export async function mergePortalPlayers(input: {
  survivorId: unknown;
  loserId: unknown;
}): Promise<PortalActionResult> {
  await requireArea("portal");
  const pair = pairSchema.safeParse([input.survivorId, input.loserId]);
  if (!pair.success) return invalid(pair.error);
  const [survivorId, loserId] = pair.data;
  try {
    await mergePlayers({ survivorId, loserId, actorUserId: await actorId() });
    refresh(survivorId);
    revalidatePath("/portal/duplicates");
    return {
      ok: true,
      message: `Merged #${loserId} into #${survivorId}. Push to update the site.`,
      playerId: survivorId,
    };
  } catch (error) {
    return failure(error);
  }
}

// ---------- Public submissions ----------

/** The submissions inbox: one status at a time, newest first. */
export async function getSubmissionInbox(input: {
  status?: unknown;
  beforeId?: unknown;
}) {
  await requireArea("portal");
  const status = z
    .enum(PLAYER_SUBMISSION_STATUSES)
    .catch("new")
    .parse(input.status);
  const beforeId = positiveId.optional().catch(undefined).parse(input.beforeId);
  return { status, ...(await listPlayerSubmissions({ status, beforeId })) };
}

export type SubmissionInbox = Awaited<ReturnType<typeof getSubmissionInbox>>;

/** One submission, to prefill the Add player form. Null when it isn't there. */
/** A reported move to start the Add player form from. Film submissions aren't new players. */
export async function getSubmissionForEntry(id: unknown) {
  await requireArea("portal");
  const parsed = positiveId.safeParse(id);
  if (!parsed.success) return null;
  const submission = await getPlayerSubmission(parsed.data);
  const payload = submission?.payload;
  return submission && payload?.type === "move"
    ? { ...submission, payload }
    : null;
}

/**
 * Add a suggested film link to its player and mark the submission accepted.
 * An editor has watched it; the link's site and shape are checked again.
 */
export async function acceptFilmSubmissionAction(
  id: unknown,
): Promise<PortalActionResult> {
  await requireArea("portal");
  const parsed = positiveId.safeParse(id);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const result = await acceptFilmSubmission({
      id: parsed.data,
      reviewerUserId: await actorId(),
    });
    refresh(result.playerId);
    revalidatePath("/portal/submissions");
    return {
      ok: true,
      message: result.added
        ? "Film added. Push to publish it."
        : "They already had that link. Marked accepted.",
      playerId: result.playerId,
    };
  } catch (error) {
    return failure(error);
  }
}

const reviewSchema = z.object({
  id: positiveId,
  status: z.enum(PLAYER_SUBMISSION_STATUSES).exclude(["new"]),
  matchedPlayerId: positiveId.optional().nullable(),
  reviewNote: optionalText(500),
});

/**
 * Close a submission without the Add player form: accepted (the move was
 * recorded on an existing player), rejected, or spam.
 */
export async function reviewSubmission(
  input: unknown,
): Promise<PortalActionResult> {
  await requireArea("portal");
  const review = reviewSchema.safeParse(input);
  if (!review.success) return invalid(review.error);
  try {
    const found = await reviewPlayerSubmission({
      ...review.data,
      reviewerUserId: await actorId(),
    });
    if (!found) return { ok: false, message: "Submission not found." };
    revalidatePath("/portal/submissions");
    return { ok: true, message: "Saved." };
  } catch (error) {
    return failure(error);
  }
}
