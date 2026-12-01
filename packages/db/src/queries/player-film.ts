import { and, count, desc, eq, inArray, sql } from "drizzle-orm";

import { primaryDb as db } from "../client";
import {
  type FilmKind,
  type FilmSite,
  MAX_FILM_PER_SPORT,
} from "../portal/constants";
import { parseFilmUrl } from "../portal/film";
import { playerFilmTable, playerSportsTable } from "../schema";
import {
  type DbTransaction,
  lockPlayer,
  markPlayerPending,
  PortalWriteError,
  requireActivePlayer,
  writePlayerAudit,
} from "./players";

// Links to a player's film elsewhere. Published: every change marks the
// player pending so the next push carries it to the site.

const filmColumns = {
  id: playerFilmTable.id,
  playerSportId: playerFilmTable.playerSportId,
  url: playerFilmTable.url,
  site: playerFilmTable.site,
  title: playerFilmTable.title,
  kind: playerFilmTable.kind,
  postedOn: playerFilmTable.postedOn,
};

export type PlayerFilmRow = {
  id: number;
  playerSportId: number;
  url: string;
  site: FilmSite;
  title: string;
  kind: FilmKind;
  postedOn: string | null;
};

/** Film for these player-sports, newest first. */
export async function listPlayerFilm(
  playerSportIds: number[],
): Promise<PlayerFilmRow[]> {
  if (playerSportIds.length === 0) return [];
  const rows = await db
    .select(filmColumns)
    .from(playerFilmTable)
    .where(inArray(playerFilmTable.playerSportId, playerSportIds))
    .orderBy(
      sql`${playerFilmTable.postedOn} desc nulls last`,
      desc(playerFilmTable.id),
    );
  return rows as PlayerFilmRow[];
}

export interface AddPlayerFilmInput {
  playerId: number;
  playerSportId: number;
  url: string;
  title: string;
  kind: FilmKind;
  postedOn?: string | null;
  actorUserId?: string | null;
}

/** Add a film link inside a transaction that already holds the player lock. */
export async function addPlayerFilmLocked(
  tx: DbTransaction,
  input: AddPlayerFilmInput,
): Promise<PlayerFilmRow> {
  const parsed = parseFilmUrl(input.url);
  if (!parsed.ok) throw new PortalWriteError("invalid_film", parsed.error);
  const [sport] = await tx
    .select({ id: playerSportsTable.id })
    .from(playerSportsTable)
    .where(
      and(
        eq(playerSportsTable.id, input.playerSportId),
        eq(playerSportsTable.playerId, input.playerId),
      ),
    );
  if (!sport) {
    throw new PortalWriteError(
      "invalid_film",
      "That sport isn't on this player.",
    );
  }
  const [existing] = await tx
    .select({ total: count() })
    .from(playerFilmTable)
    .where(eq(playerFilmTable.playerSportId, input.playerSportId));
  if ((existing?.total ?? 0) >= MAX_FILM_PER_SPORT) {
    throw new PortalWriteError(
      "invalid_film",
      `A player keeps at most ${MAX_FILM_PER_SPORT} film links per sport. Remove one first.`,
    );
  }
  const [row] = await tx
    .insert(playerFilmTable)
    .values({
      playerSportId: input.playerSportId,
      url: parsed.url,
      site: parsed.site,
      title: input.title.trim(),
      kind: input.kind,
      postedOn: input.postedOn ?? null,
      createdByUserId: input.actorUserId ?? null,
    })
    .onConflictDoNothing({
      target: [playerFilmTable.playerSportId, playerFilmTable.url],
    })
    .returning(filmColumns);
  if (!row) {
    throw new PortalWriteError(
      "film_exists",
      "This player already has that film link.",
    );
  }
  await writePlayerAudit(tx, {
    playerId: input.playerId,
    entity: "player_film",
    entityId: row.id,
    action: "add",
    after: {
      url: row.url,
      title: row.title,
      kind: row.kind,
      postedOn: row.postedOn,
    },
    actorUserId: input.actorUserId,
  });
  await markPlayerPending(tx, input.playerId);
  return row as PlayerFilmRow;
}

/** Add a link to a player's film in one sport. */
export async function addPlayerFilm(input: AddPlayerFilmInput) {
  return db.transaction(async (tx) => {
    await lockPlayer(tx, input.playerId);
    await requireActivePlayer(tx, input.playerId);
    return addPlayerFilmLocked(tx, input);
  });
}

/** Remove one of a player's film links. */
export async function removePlayerFilm(input: {
  playerId: number;
  id: number;
  actorUserId?: string | null;
}) {
  return db.transaction(async (tx) => {
    await lockPlayer(tx, input.playerId);
    await requireActivePlayer(tx, input.playerId);
    const [row] = await tx
      .delete(playerFilmTable)
      .where(
        and(
          eq(playerFilmTable.id, input.id),
          inArray(
            playerFilmTable.playerSportId,
            tx
              .select({ id: playerSportsTable.id })
              .from(playerSportsTable)
              .where(eq(playerSportsTable.playerId, input.playerId)),
          ),
        ),
      )
      .returning(filmColumns);
    if (!row) {
      throw new PortalWriteError("film_not_found", "That film link is gone.");
    }
    await writePlayerAudit(tx, {
      playerId: input.playerId,
      entity: "player_film",
      entityId: row.id,
      action: "remove",
      before: { url: row.url, title: row.title, kind: row.kind },
      actorUserId: input.actorUserId,
    });
    await markPlayerPending(tx, input.playerId);
  });
}
