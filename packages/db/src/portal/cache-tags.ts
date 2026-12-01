import type { RecruitmentKind } from "./constants";

/** Cache tags for Next.js `"use cache"` transfer portal and player data on the public web app. */

/** The id-to-slug index the proxy and sitemap read. Expired by every push. */
export const PLAYER_INDEX_TAG = "portal:players";

/**
 * One sport's tracker for one cycle: the page's first rows and its JSON. The
 * transfer portal and high school recruiting are separate trackers, so a push
 * of one never expires the other.
 */
export function portalWireTag(
  sportSlug: string,
  cycleYear: number,
  kind: RecruitmentKind = "transfer",
) {
  return kind === "high_school"
    ? `recruiting:${sportSlug}:${cycleYear}`
    : `portal:${sportSlug}:${cycleYear}`;
}

/** One player's profile page. Never share a tag across player pages. */
export function playerTag(playerId: number) {
  return `player:${playerId}`;
}
