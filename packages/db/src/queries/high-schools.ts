import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { primaryDb as db } from "../client";
import { highSchoolsTable, playersTable } from "../schema";
import {
  type DbTransaction,
  lockPlayer,
  markPlayerPending,
  PortalWriteError,
  writePlayerAudit,
} from "./players";

// The managed list of high schools. A player links to one by
// `players.high_school_id`; `players.high_school_name` is a copy of its name
// that every write here keeps in step, so the publish and the site read the
// name without a join.

export interface HighSchoolInput {
  name: string;
  city?: string | null;
  state?: string | null;
}

function clean(input: HighSchoolInput) {
  return {
    name: input.name.trim().replace(/\s+/g, " "),
    city: input.city?.trim() || null,
    state: input.state?.trim().toUpperCase() || null,
  };
}

function isUniqueViolation(error: unknown) {
  const own = (error as { code?: string })?.code;
  const cause = (error as { cause?: { code?: string } })?.cause?.code;
  return own === "23505" || cause === "23505";
}

const exists = (name: string) =>
  new PortalWriteError(
    "high_school_exists",
    `${name} is already on the list in that city and state.`,
  );

// Written out in full: Drizzle prints a column of the outer table as a bare
// name, which inside this subquery would mean players.id.
const playerCount = sql<number>`(
  select count(*)::int from public.players p
  where p.high_school_id = "high_schools"."id" and p.merged_into_id is null
)`.mapWith(Number);

const listColumns = {
  id: highSchoolsTable.id,
  name: highSchoolsTable.name,
  city: highSchoolsTable.city,
  state: highSchoolsTable.state,
  players: playerCount,
};

/**
 * The list, by name. A query matches the name anywhere, or the city, and
 * puts names that start with it first.
 */
export function listHighSchools(
  input: { query?: string; limit?: number } = {},
) {
  const needle = (input.query ?? "")
    .trim()
    .replaceAll("%", "")
    .replaceAll("_", "");
  const select = db.select(listColumns).from(highSchoolsTable);
  if (!needle) {
    return select
      .orderBy(asc(highSchoolsTable.name), asc(highSchoolsTable.id))
      .limit(input.limit ?? 200);
  }
  return select
    .where(
      sql`${highSchoolsTable.name} ilike ${`%${needle}%`} or ${highSchoolsTable.city} ilike ${`${needle}%`}`,
    )
    .orderBy(
      sql`(${highSchoolsTable.name} ilike ${`${needle}%`}) desc`,
      asc(highSchoolsTable.name),
      asc(highSchoolsTable.id),
    )
    .limit(input.limit ?? 200);
}

/** The picker's suggestions: nothing until two characters are typed. */
export async function searchHighSchools(query: string, limit = 8) {
  if (query.trim().replaceAll("%", "").replaceAll("_", "").length < 2) {
    return [];
  }
  return listHighSchools({ query, limit });
}

export async function createHighSchool(input: HighSchoolInput) {
  const values = clean(input);
  try {
    const [row] = await db.insert(highSchoolsTable).values(values).returning({
      id: highSchoolsTable.id,
      name: highSchoolsTable.name,
      city: highSchoolsTable.city,
      state: highSchoolsTable.state,
    });
    return row!;
  } catch (error) {
    if (isUniqueViolation(error)) throw exists(values.name);
    throw error;
  }
}

/**
 * The high school a player write should link to. An id links that school and
 * copies its name. A name alone (an older form, a submission) links the school
 * with that name, preferring one in the player's state and city, and adds it
 * to the list when there is none. Neither means no high school.
 */
export async function resolveHighSchool(
  tx: DbTransaction,
  input: {
    highSchoolId?: number | null;
    highSchoolName?: string | null;
    city?: string | null;
    state?: string | null;
  },
): Promise<{ id: number; name: string } | null> {
  if (input.highSchoolId) {
    const [row] = await tx
      .select({ id: highSchoolsTable.id, name: highSchoolsTable.name })
      .from(highSchoolsTable)
      .where(eq(highSchoolsTable.id, input.highSchoolId));
    if (!row) {
      throw new PortalWriteError(
        "high_school_not_found",
        "That high school isn't on the list any more. Pick it again.",
      );
    }
    return row;
  }
  const name = input.highSchoolName?.trim().replace(/\s+/g, " ");
  if (!name) return null;
  const { city, state } = clean({ name, city: input.city, state: input.state });

  const find = () =>
    tx
      .select({ id: highSchoolsTable.id, name: highSchoolsTable.name })
      .from(highSchoolsTable)
      .where(sql`lower(${highSchoolsTable.name}) = lower(${name})`)
      .orderBy(
        sql`(lower(coalesce(${highSchoolsTable.state}, '')) = lower(${state ?? ""})) desc`,
        sql`(lower(coalesce(${highSchoolsTable.city}, '')) = lower(${city ?? ""})) desc`,
        asc(highSchoolsTable.id),
      )
      .limit(1);

  const [found] = await find();
  if (found) return found;
  const [created] = await tx
    .insert(highSchoolsTable)
    .values({ name, city, state })
    .onConflictDoNothing()
    .returning({ id: highSchoolsTable.id, name: highSchoolsTable.name });
  if (created) return created;
  // Another save added it a moment ago.
  const [raced] = await find();
  return raced ?? null;
}

/** Lock every active player at a school, lowest id first so two writes can't deadlock. */
async function lockSchoolPlayers(tx: DbTransaction, highSchoolId: number) {
  const players = await tx
    .select({
      id: playersTable.id,
      highSchoolName: playersTable.highSchoolName,
    })
    .from(playersTable)
    .where(
      and(
        eq(playersTable.highSchoolId, highSchoolId),
        isNull(playersTable.mergedIntoId),
      ),
    )
    .orderBy(asc(playersTable.id));
  for (const player of players) await lockPlayer(tx, player.id);
  return players;
}

/** Point players at a school's (new) name, and queue the change for the next push. */
async function relinkPlayers(
  tx: DbTransaction,
  players: { id: number; highSchoolName: string | null }[],
  school: { id: number; name: string },
  actorUserId: string | null | undefined,
) {
  for (const player of players) {
    await tx
      .update(playersTable)
      .set({ highSchoolId: school.id, highSchoolName: school.name })
      .where(eq(playersTable.id, player.id));
    if (player.highSchoolName === school.name) continue;
    await writePlayerAudit(tx, {
      playerId: player.id,
      entity: "players",
      entityId: player.id,
      action: "update",
      before: { highSchoolName: player.highSchoolName },
      after: { highSchoolName: school.name },
      actorUserId,
    });
    await markPlayerPending(tx, player.id);
  }
}

/** Fix a school's name, city, or state. A new name reaches every player linked to it. */
export async function updateHighSchool(
  input: HighSchoolInput & { id: number; actorUserId?: string | null },
) {
  const values = clean(input);
  try {
    return await db.transaction(async (tx) => {
      const players = await lockSchoolPlayers(tx, input.id);
      const [school] = await tx
        .update(highSchoolsTable)
        .set({ ...values, updatedAt: sql`now()` })
        .where(eq(highSchoolsTable.id, input.id))
        .returning({
          id: highSchoolsTable.id,
          name: highSchoolsTable.name,
          city: highSchoolsTable.city,
          state: highSchoolsTable.state,
        });
      if (!school) {
        throw new PortalWriteError(
          "high_school_not_found",
          "That high school isn't on the list any more.",
        );
      }
      // Merged-away players keep the link but are never published.
      await tx
        .update(playersTable)
        .set({ highSchoolName: school.name })
        .where(eq(playersTable.highSchoolId, school.id));
      await relinkPlayers(tx, players, school, input.actorUserId);
      return { ...school, players: players.length };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw exists(values.name);
    throw error;
  }
}

/**
 * Fold a duplicate into the school to keep: its players move over and take
 * the kept school's name, then the duplicate is removed from the list.
 */
export async function mergeHighSchools(input: {
  fromId: number;
  intoId: number;
  actorUserId?: string | null;
}) {
  if (input.fromId === input.intoId) {
    throw new PortalWriteError(
      "high_school_merge_same",
      "Pick a different school to keep.",
    );
  }
  return db.transaction(async (tx) => {
    const players = await lockSchoolPlayers(tx, input.fromId);
    const [into] = await tx
      .select({ id: highSchoolsTable.id, name: highSchoolsTable.name })
      .from(highSchoolsTable)
      .where(eq(highSchoolsTable.id, input.intoId))
      .for("update");
    const [from] = await tx
      .select({ id: highSchoolsTable.id })
      .from(highSchoolsTable)
      .where(eq(highSchoolsTable.id, input.fromId))
      .for("update");
    if (!into || !from) {
      throw new PortalWriteError(
        "high_school_not_found",
        "One of those high schools isn't on the list any more.",
      );
    }
    await relinkPlayers(tx, players, into, input.actorUserId);
    await tx
      .update(playersTable)
      .set({ highSchoolId: into.id, highSchoolName: into.name })
      .where(eq(playersTable.highSchoolId, from.id));
    await tx.delete(highSchoolsTable).where(eq(highSchoolsTable.id, from.id));
    return { id: into.id, name: into.name, moved: players.length };
  });
}
