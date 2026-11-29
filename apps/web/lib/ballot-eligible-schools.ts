import type { SportParam } from "@redshirt-sports/clients/espn";
import { client } from "@redshirt-sports/sanity/client";
import { ballotSchoolIdsBySportAndSubgroupingQuery } from "@redshirt-sports/sanity/queries";

/**
 * Sanity ids of the schools a ballot for this poll may rank: the same set the
 * vote form lists. The form is not a boundary, so the API checks against this.
 */
export async function getBallotEligibleSanityIds(
  sport: SportParam,
  pollSlug: string,
): Promise<Set<string>> {
  const ids = await client.fetch(ballotSchoolIdsBySportAndSubgroupingQuery, {
    sport,
    subgrouping: pollSlug,
  });
  return new Set(ids ?? []);
}
