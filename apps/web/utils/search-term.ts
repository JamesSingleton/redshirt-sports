/**
 * Longest search term sent to Sanity. Each distinct term is a fresh cache entry
 * and a full-text query, so an unbounded term only adds cost.
 */
export const MAX_SEARCH_LENGTH = 100;

/** A search param as a trimmed, bounded term; a repeated param uses its first value. */
export function normalizeSearchTerm(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
}
