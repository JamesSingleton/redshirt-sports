import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";

import { primaryDb as db } from "../client";
import type { PlayerSubmissionStatus } from "../portal/constants";
import {
  type SubmissionPayload,
  type Submitter,
  submissionPayloadSchema,
} from "../portal/submission";
import {
  highSchoolsTable,
  playerSportsTable,
  playerSubmissionsTable,
  schoolsTable,
  sportsTable,
  usersTable,
} from "../schema";
import { addPlayerFilmLocked } from "./player-film";
import { lockPlayer, PortalWriteError, requireActivePlayer } from "./players";

// The public submissions inbox. A reported move never touches the player
// tables: an editor reads it and enters the move themselves. A film link is
// one click: `acceptFilmSubmission` attaches it once an editor has watched it.

/** Store a submission from the public form. Inputs are validated by the caller. */
export async function createPlayerSubmission(
  input: Submitter & { payload: SubmissionPayload },
) {
  const [row] = await db
    .insert(playerSubmissionsTable)
    .values({
      submitterRole: input.submitterRole,
      submitterName: input.submitterName,
      submitterEmail: input.submitterEmail,
      payload: input.payload,
    })
    .returning({ id: playerSubmissionsTable.id });
  if (!row) throw new Error("Submission insert returned no row.");
  return row;
}

/**
 * The schools a public form picked from our lists, as we have them: the form
 * sends only ids, so their names come from here, never from the browser.
 * Ids that aren't on file are left out. Read-only: a submission never adds
 * a school.
 */
export async function lookupSubmissionSchools(input: {
  schoolIds: string[];
  highSchoolId?: number;
}) {
  const ids = [...new Set(input.schoolIds)].slice(0, 4);
  const [schools, highSchools] = await Promise.all([
    ids.length > 0
      ? db
          .select({
            id: schoolsTable.id,
            name: sql<string>`coalesce(${schoolsTable.name}, ${schoolsTable.shortName})`,
          })
          .from(schoolsTable)
          .where(inArray(schoolsTable.id, ids))
      : [],
    input.highSchoolId
      ? db
          .select({ id: highSchoolsTable.id, name: highSchoolsTable.name })
          .from(highSchoolsTable)
          .where(eq(highSchoolsTable.id, input.highSchoolId))
      : [],
  ]);
  return {
    schools: new Map(
      schools
        .filter((school) => school.name)
        .map((school) => [school.id, school.name]),
    ),
    highSchool: highSchools[0] ?? null,
  };
}

const inboxColumns = {
  id: playerSubmissionsTable.id,
  status: playerSubmissionsTable.status,
  submitterRole: playerSubmissionsTable.submitterRole,
  submitterName: playerSubmissionsTable.submitterName,
  submitterEmail: playerSubmissionsTable.submitterEmail,
  payload: playerSubmissionsTable.payload,
  matchedPlayerId: playerSubmissionsTable.matchedPlayerId,
  reviewNote: playerSubmissionsTable.reviewNote,
  reviewedAt: playerSubmissionsTable.reviewedAt,
  createdAt: playerSubmissionsTable.createdAt,
};

interface InboxRow {
  id: number;
  status: string;
  submitterRole: string;
  submitterName: string | null;
  submitterEmail: string;
  payload: unknown;
  matchedPlayerId: number | null;
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

/** A stored row with its payload parsed; null when the payload is unreadable. */
function toSubmission(row: InboxRow) {
  const parsed = submissionPayloadSchema.safeParse(row.payload);
  return {
    ...row,
    status: row.status as PlayerSubmissionStatus,
    payload: parsed.success ? parsed.data : null,
  };
}

export type PlayerSubmission = ReturnType<typeof toSubmission>;

export const SUBMISSIONS_PAGE_SIZE = 25;

/**
 * Submissions with a status, newest first, a page at a time (keyset on id,
 * using the `(status, created_at)` index's order; ids rise with time).
 */
export async function listPlayerSubmissions(input: {
  status: PlayerSubmissionStatus;
  beforeId?: number;
}) {
  const rows = await db
    .select({
      ...inboxColumns,
      reviewer: sql<
        string | null
      >`nullif(trim(${usersTable.firstName} || ' ' || ${usersTable.lastName}), '')`,
    })
    .from(playerSubmissionsTable)
    .leftJoin(
      usersTable,
      eq(usersTable.id, playerSubmissionsTable.reviewedByUserId),
    )
    .where(
      and(
        eq(playerSubmissionsTable.status, input.status),
        input.beforeId
          ? lt(playerSubmissionsTable.id, input.beforeId)
          : undefined,
      ),
    )
    .orderBy(desc(playerSubmissionsTable.id))
    .limit(SUBMISSIONS_PAGE_SIZE + 1);
  return {
    submissions: rows
      .slice(0, SUBMISSIONS_PAGE_SIZE)
      .map(({ reviewer, ...row }) => ({ ...toSubmission(row), reviewer })),
    hasMore: rows.length > SUBMISSIONS_PAGE_SIZE,
  };
}

export async function getPlayerSubmission(id: number) {
  const [row] = await db
    .select(inboxColumns)
    .from(playerSubmissionsTable)
    .where(eq(playerSubmissionsTable.id, id));
  return row ? toSubmission(row) : null;
}

/** How many are waiting, for the inbox badge. */
export async function countNewPlayerSubmissions() {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(playerSubmissionsTable)
    .where(eq(playerSubmissionsTable.status, "new"));
  return Number(row?.count ?? 0);
}

/**
 * Record what an editor decided. `matchedPlayerId` ties an accepted
 * submission to the player it was entered for. Returns false for an unknown id.
 */
export async function reviewPlayerSubmission(input: {
  id: number;
  status: Exclude<PlayerSubmissionStatus, "new">;
  matchedPlayerId?: number | null;
  reviewNote?: string | null;
  reviewerUserId?: string | null;
}) {
  const updated = await db
    .update(playerSubmissionsTable)
    .set({
      status: input.status,
      matchedPlayerId: input.matchedPlayerId ?? null,
      reviewNote: input.reviewNote ?? null,
      reviewedByUserId: input.reviewerUserId ?? null,
      reviewedAt: new Date(),
    })
    .where(eq(playerSubmissionsTable.id, input.id))
    .returning({ id: playerSubmissionsTable.id });
  return updated.length > 0;
}

/**
 * Attach a suggested film link to its player and mark the submission
 * accepted, together. A link the player already has just closes the
 * submission. Refused unless the submission is new and is film.
 */
export async function acceptFilmSubmission(input: {
  id: number;
  reviewerUserId?: string | null;
}) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        status: playerSubmissionsTable.status,
        payload: playerSubmissionsTable.payload,
      })
      .from(playerSubmissionsTable)
      .where(eq(playerSubmissionsTable.id, input.id))
      .for("update");
    const parsed = submissionPayloadSchema.safeParse(row?.payload);
    if (!row || !parsed.success || parsed.data.type !== "film") {
      throw new PortalWriteError(
        "invalid_film",
        "That submission isn't a film link.",
      );
    }
    if (row.status !== "new") {
      throw new PortalWriteError(
        "invalid_film",
        "That submission was already reviewed.",
      );
    }
    const film = parsed.data;
    await lockPlayer(tx, film.playerId);
    await requireActivePlayer(tx, film.playerId);
    const [sport] = await tx
      .select({ id: playerSportsTable.id })
      .from(playerSportsTable)
      .innerJoin(sportsTable, eq(sportsTable.id, playerSportsTable.sportId))
      .where(
        and(
          eq(playerSportsTable.playerId, film.playerId),
          eq(sportsTable.slug, film.sportSlug),
        ),
      );
    if (!sport) {
      throw new PortalWriteError(
        "invalid_film",
        "The player no longer plays that sport here.",
      );
    }
    let added = true;
    try {
      await addPlayerFilmLocked(tx, {
        playerId: film.playerId,
        playerSportId: sport.id,
        url: film.url,
        title: film.title,
        kind: film.kind,
        postedOn: film.postedOn ?? null,
        actorUserId: input.reviewerUserId,
      });
    } catch (error) {
      if (
        !(error instanceof PortalWriteError && error.code === "film_exists")
      ) {
        throw error;
      }
      added = false;
    }
    await tx
      .update(playerSubmissionsTable)
      .set({
        status: "accepted",
        matchedPlayerId: film.playerId,
        reviewedByUserId: input.reviewerUserId ?? null,
        reviewedAt: new Date(),
      })
      .where(eq(playerSubmissionsTable.id, input.id));
    return { playerId: film.playerId, added };
  });
}
