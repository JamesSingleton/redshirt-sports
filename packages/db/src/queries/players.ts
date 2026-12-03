import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { primaryDb as db } from "../client";
import { isValidPosition, POSITIONS_BY_SPORT } from "../portal/constants";
import { normalizePlayerName, playerSlug } from "../portal/player-url";
import {
  playerAuditLogTable,
  playerEnrollmentsTable,
  playerSportsTable,
  playersTable,
  schoolsTable,
  sportsTable,
} from "../schema";
import { resolveHighSchool } from "./high-schools";

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

/** A rule the admin can fix (wrong order of events, duplicate entry), as opposed to a bug. */
export class PortalWriteError extends Error {
  constructor(
    readonly code:
      | "player_not_found"
      | "player_merged"
      | "invalid_position"
      | "recruitment_not_found"
      | "recruitment_open"
      | "not_staged"
      | "mixed_recruitments"
      | "current_school_mismatch"
      | "invalid_transition"
      | "event_not_found"
      | "event_already_voided"
      | "later_recruitment_exists"
      | "merge_same_player"
      | "merge_id_conflict"
      | "external_id_taken"
      | "external_id_exists"
      | "external_id_not_found"
      | "invalid_film"
      | "film_exists"
      | "film_not_found"
      | "invalid_recruiter"
      | "already_in_college"
      | "class_mismatch"
      | "enrollment_not_found"
      | "invalid_years"
      | "high_school_not_found"
      | "high_school_exists"
      | "high_school_merge_same",
    message: string,
  ) {
    super(message);
    this.name = "PortalWriteError";
  }
}

/** Advisory lock key shared by every player write (shared) and the push (exclusive). */
export const PORTAL_PUSH_LOCK_SQL = sql`hashtextextended('portal:push', 0)`;

/**
 * Serialize every write for one player, and keep it out of a running push.
 *
 * Writes hold the push lock in shared mode, so they never block each other but
 * wait while a push holds it exclusively: a save can't commit between the
 * push reading a player and clearing their pending flag, which would leave
 * that save marked as published when it wasn't.
 *
 * Transaction-scoped advisory locks: released on commit/rollback, and safe
 * through the Supavisor transaction pooler. Always push lock first, then the
 * player, so the two can't deadlock.
 */
export async function lockPlayer(tx: DbTransaction, playerId: number) {
  await tx.execute(
    sql`select pg_advisory_xact_lock_shared(${PORTAL_PUSH_LOCK_SQL})`,
  );
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`player:${playerId}`}, 0))`,
  );
}

/** Flag the player as having unpublished changes. Keeps the oldest timestamp. */
export async function markPlayerPending(tx: DbTransaction, playerId: number) {
  await tx
    .update(playersTable)
    .set({ pendingSince: sql`coalesce(${playersTable.pendingSince}, now())` })
    .where(eq(playersTable.id, playerId));
}

export interface AuditEntry {
  playerId: number;
  entity: string;
  entityId: number;
  action: string;
  before?: unknown;
  after?: unknown;
  actorUserId?: string | null;
}

export async function writePlayerAudit(tx: DbTransaction, entry: AuditEntry) {
  await tx.insert(playerAuditLogTable).values({
    playerId: entry.playerId,
    entity: entry.entity,
    entityId: entry.entityId,
    action: entry.action,
    before: entry.before ?? null,
    after: entry.after ?? null,
    actorUserId: entry.actorUserId ?? null,
  });
}

export interface CreatePlayerInput {
  firstName: string;
  lastName: string;
  suffix?: string | null;
  hometownCity?: string | null;
  hometownState?: string | null;
  /** The school on the list; wins over `highSchoolName`. */
  highSchoolId?: number | null;
  /** A typed name, found on the list or added to it. */
  highSchoolName?: string | null;
  hsGradYear?: number | null;
  actorUserId?: string | null;
}

export async function createPlayer(
  tx: DbTransaction,
  input: CreatePlayerInput,
) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const suffix = input.suffix?.trim() || null;
  const highSchool = await resolveHighSchool(tx, {
    highSchoolId: input.highSchoolId,
    highSchoolName: input.highSchoolName,
    city: input.hometownCity,
    state: input.hometownState,
  });
  const [player] = await tx
    .insert(playersTable)
    .values({
      firstName,
      lastName,
      suffix,
      slug: playerSlug(firstName, lastName, suffix),
      nameSearch: normalizePlayerName(firstName, lastName, suffix),
      hometownCity: input.hometownCity?.trim() || null,
      hometownState: input.hometownState?.trim() || null,
      highSchoolId: highSchool?.id ?? null,
      highSchoolName: highSchool?.name ?? null,
      hsGradYear: input.hsGradYear ?? null,
      pendingSince: sql`now()`,
    })
    .returning({
      id: playersTable.id,
      slug: playersTable.slug,
      nameSearch: playersTable.nameSearch,
      pendingSince: playersTable.pendingSince,
    });
  if (!player) throw new Error("Player insert returned no row.");
  await refreshDuplicatePairs(tx, player.id);
  await writePlayerAudit(tx, {
    playerId: player.id,
    entity: "players",
    entityId: player.id,
    action: "create",
    after: { firstName, lastName, suffix },
    actorUserId: input.actorUserId,
  });
  return player;
}

/** Trigram similarity a stored look-alike needs (pg_trgm's own default is 0.3). */
const DUPLICATE_PAIR_SIMILARITY = 0.4;
/** Closest names kept per player. */
const DUPLICATE_PAIRS_PER_PLAYER = 10;

/**
 * Replace a player's stored look-alikes with their closest names now on file.
 * Run when a player is added or renamed, inside that write's transaction, so
 * the duplicate queue reads pairs instead of searching every name on load.
 * A merged-away player keeps none.
 */
export async function refreshDuplicatePairs(
  tx: DbTransaction,
  playerId: number,
) {
  await tx.execute(sql`
    delete from public.player_duplicate_pairs
    where player_a_id = ${playerId} or player_b_id = ${playerId}
  `);
  await tx.execute(sql`
    insert into public.player_duplicate_pairs (player_a_id, player_b_id, score)
    select least(p.id, m.id), greatest(p.id, m.id), m.score
    from public.players p
    cross join lateral (
      select o.id, extensions.similarity(o.name_search, p.name_search) as score
      from public.players o
      where o.name_search operator(extensions.%) p.name_search
        and o.id <> p.id
        and o.merged_into_id is null
        and extensions.similarity(o.name_search, p.name_search) >= ${DUPLICATE_PAIR_SIMILARITY}
      order by score desc, o.id
      limit ${DUPLICATE_PAIRS_PER_PLAYER}
    ) m
    where p.id = ${playerId} and p.merged_into_id is null
    on conflict (player_a_id, player_b_id) do update set score = excluded.score
  `);
}

/** Refuses ids that don't exist or were merged away. */
export async function requireActivePlayer(tx: DbTransaction, playerId: number) {
  const [player] = await tx
    .select({ id: playersTable.id, mergedIntoId: playersTable.mergedIntoId })
    .from(playersTable)
    .where(eq(playersTable.id, playerId));
  if (!player) {
    throw new PortalWriteError("player_not_found", "Player not found.");
  }
  if (player.mergedIntoId !== null) {
    throw new PortalWriteError(
      "player_merged",
      `Player was merged into ${player.mergedIntoId}.`,
    );
  }
  return player;
}

export interface PlayerSportAttributes {
  position?: string | null;
  heightIn?: number | null;
  weightLb?: number | null;
  jerseyNumber?: number | null;
}

/** Get or create the player's row for a sport, updating any attributes passed. */
export async function ensurePlayerSport(
  tx: DbTransaction,
  playerId: number,
  sportId: string,
  attributes: PlayerSportAttributes = {},
) {
  if (attributes.position) {
    const [sport] = await tx
      .select({ slug: sportsTable.slug })
      .from(sportsTable)
      .where(eq(sportsTable.id, sportId));
    const slug = sport?.slug ?? "";
    if (
      POSITIONS_BY_SPORT[slug] &&
      !isValidPosition(slug, attributes.position)
    ) {
      throw new PortalWriteError(
        "invalid_position",
        `${attributes.position} is not a ${slug} position.`,
      );
    }
  }
  const provided = Object.fromEntries(
    Object.entries(attributes).filter(([, value]) => value !== undefined),
  ) as PlayerSportAttributes;
  const [row] = await tx
    .insert(playerSportsTable)
    .values({ playerId, sportId, ...provided })
    .onConflictDoUpdate({
      target: [playerSportsTable.playerId, playerSportsTable.sportId],
      // Always touch a column so the row comes back even when nothing changed.
      set: { ...provided, updatedAt: sql`now()` },
    })
    .returning({ id: playerSportsTable.id });
  if (!row) throw new Error("Player sport upsert returned no row.");
  return row;
}

export interface SimilarPlayer {
  id: number;
  firstName: string;
  lastName: string;
  suffix: string | null;
  slug: string;
  hometownCity: string | null;
  hometownState: string | null;
  hsGradYear: number | null;
  similarity: number;
  /** Current school per sport, e.g. "Montana (football)". */
  currentSchools: string[];
  /** Sports the player is on file for, and their current school ids: to tell namesakes apart. */
  sportIds: string[];
  currentSchoolIds: string[];
}

/**
 * Existing players whose names look like `name`, best match first. Shown while
 * an admin types a new player so a duplicate is caught before it is created.
 * Uses the trigram index on `players.name_search`.
 */
export async function findSimilarPlayers(
  name: string,
  { limit = 8, executor = db }: { limit?: number; executor?: DbExecutor } = {},
): Promise<SimilarPlayer[]> {
  const needle = normalizePlayerName(name);
  if (needle.length < 3) return [];

  const similarity = sql<number>`extensions.similarity(${playersTable.nameSearch}, ${needle})`;
  const matches = await executor
    .select({
      id: playersTable.id,
      firstName: playersTable.firstName,
      lastName: playersTable.lastName,
      suffix: playersTable.suffix,
      slug: playersTable.slug,
      hometownCity: playersTable.hometownCity,
      hometownState: playersTable.hometownState,
      hsGradYear: playersTable.hsGradYear,
      similarity,
    })
    .from(playersTable)
    .where(
      and(
        sql`${playersTable.nameSearch} operator(extensions.%) ${needle}`,
        isNull(playersTable.mergedIntoId),
      ),
    )
    .orderBy(desc(similarity), playersTable.id)
    .limit(limit);
  if (matches.length === 0) return [];

  const ids = matches.map((match) => match.id);
  const sports = await executor
    .select({
      playerId: playerSportsTable.playerId,
      sportId: playerSportsTable.sportId,
    })
    .from(playerSportsTable)
    .where(inArray(playerSportsTable.playerId, ids));
  const schools = await executor
    .select({
      playerId: playerSportsTable.playerId,
      sportSlug: sportsTable.slug,
      schoolId: playerEnrollmentsTable.schoolId,
      schoolName: sql<string>`coalesce(${schoolsTable.name}, ${playerEnrollmentsTable.schoolName})`,
    })
    .from(playerEnrollmentsTable)
    .innerJoin(
      playerSportsTable,
      eq(playerSportsTable.id, playerEnrollmentsTable.playerSportId),
    )
    .innerJoin(sportsTable, eq(sportsTable.id, playerSportsTable.sportId))
    .leftJoin(
      schoolsTable,
      eq(schoolsTable.id, playerEnrollmentsTable.schoolId),
    )
    .where(
      and(
        inArray(playerSportsTable.playerId, ids),
        isNull(playerEnrollmentsTable.endYear),
      ),
    );

  return matches.map((match) => ({
    ...match,
    similarity: Number(match.similarity),
    currentSchools: schools
      .filter((school) => school.playerId === match.id)
      .map((school) => `${school.schoolName} (${school.sportSlug})`),
    sportIds: sports
      .filter((sport) => sport.playerId === match.id)
      .map((sport) => sport.sportId),
    currentSchoolIds: schools.flatMap((school) =>
      school.playerId === match.id && school.schoolId ? [school.schoolId] : [],
    ),
  }));
}
