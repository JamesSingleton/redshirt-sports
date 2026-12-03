import "server-only";

import { playerPath } from "@redshirt-sports/db/portal";
import { PLAYER_INDEX_TAG } from "@redshirt-sports/db/portal/cache-tags";
import { searchPublishedPlayers } from "@redshirt-sports/db/queries";
import type { DynamicFetchOptions } from "@redshirt-sports/sanity/live";
import { searchEntitiesQuery } from "@redshirt-sports/sanity/queries";
import type { SearchEntitiesQueryResult } from "@redshirt-sports/sanity/types";
import { cacheLife, cacheTag } from "next/cache";

import { portalSportLabel } from "@/components/portal/wire-format";
import { portalIsPublic } from "@/lib/portal-data";
import { sanityFetchPage } from "@/lib/sanity-fetch";

export type SearchTeam = SearchEntitiesQueryResult["teams"][number];
export type SearchPerson = SearchEntitiesQueryResult["people"][number];
export type SearchShortcut = SearchEntitiesQueryResult["shortcuts"][number];

export type SearchPlayer = {
  id: number;
  name: string;
  path: string;
  position: string | null;
  sport: string | null;
};

export type SearchEntities = {
  shortcuts: SearchShortcut[];
  teams: SearchTeam[];
  players: SearchPlayer[];
  people: SearchPerson[];
};

export const NO_ENTITIES: SearchEntities = {
  shortcuts: [],
  teams: [],
  players: [],
  people: [],
};

/** Players shown for one search. */
const PLAYER_LIMIT = 6;

const lower = (value: string | null | undefined) => value?.toLowerCase();

/**
 * Lifts teams whose name is exactly the search, so "Delaware" opens on the
 * University of Delaware, not Delaware State, and "michigan wolverines" on
 * Michigan. Otherwise keeps the query's order.
 */
export function rankTeams(teams: SearchTeam[], term: string): SearchTeam[] {
  const wanted = term.trim().toLowerCase().replace(/\s+/g, " ");
  const isExact = (team: SearchTeam) =>
    [
      team.name,
      team.shortName,
      team.abbreviation,
      ...(team.aliases ?? []),
      `${team.shortName ?? team.name} ${team.nickname ?? ""}`.trim(),
    ].some((name) => lower(name) === wanted);
  return [...teams.filter(isExact), ...teams.filter((team) => !isExact(team))];
}

/**
 * Players by name from the published portal. Shared across instances and
 * dropped whenever the portal publishes, like the player pages.
 */
async function cachedPlayerSearch(term: string): Promise<SearchPlayer[]> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86_400 });
  cacheTag(PLAYER_INDEX_TAG);

  const players = await searchPublishedPlayers(term, PLAYER_LIMIT);
  return players.map((player) => ({
    id: player.id,
    name: [player.firstName, player.lastName, player.suffix]
      .filter(Boolean)
      .join(" "),
    path: playerPath(player),
    position: player.position,
    sport: player.sportSlug ? portalSportLabel(player.sportSlug) : null,
  }));
}

/** Player search fails soft: the rest of search still answers without it. */
async function searchPlayers(term: string): Promise<SearchPlayer[]> {
  if (!portalIsPublic()) return [];
  try {
    return await cachedPlayerSearch(term);
  } catch (error) {
    console.error("Player search failed:", error);
    return [];
  }
}

/**
 * Everything search shows besides stories: pinned pages, teams, players and
 * writers. `textQuery` is the `toTextQuery` form of `term`.
 */
export async function searchEntities({
  term,
  textQuery,
  perspective,
  stega,
}: DynamicFetchOptions & {
  term: string;
  textQuery: string;
}): Promise<SearchEntities> {
  if (!textQuery) return NO_ENTITIES;
  const [{ data }, players] = await Promise.all([
    sanityFetchPage({
      query: searchEntitiesQuery,
      params: { q: textQuery },
      perspective,
      stega,
    }),
    searchPlayers(term),
  ]);
  return {
    shortcuts: data.shortcuts,
    teams: rankTeams(data.teams, term),
    players,
    people: data.people,
  };
}
