/**
 * ESPN season type codes. Kept out of `schema.ts` so client code (week labels
 * on team pages) can use them without bundling Drizzle and `node:crypto`.
 */
export const SEASON_TYPE_CODES = {
  PRESEASON: 1,
  REGULAR_SEASON: 2,
  POSTSEASON: 3,
  OFF_SEASON: 4,
} as const;
