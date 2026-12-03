const DAY_MS = 86_400_000;

/** Days for a story's relevance to halve against the newest match. */
export const RECENCY_HALF_LIFE_DAYS = 120;

/**
 * The least an old story keeps, so an exact headline match from years ago
 * still beats a passing mention in this week's notebook.
 */
export const RECENCY_FLOOR = 0.2;

type Ranked = { _score: number; publishedAt: string | null };

/**
 * Orders text matches the way a news reader expects: relevance first, but a
 * story fades as it ages. Age is measured from the newest match, not the
 * clock, so the order is the same every time it is rendered and cached.
 */
export function rankSearchResults<T extends Ranked>(results: T[]): T[] {
  const dated = results.map((result, index) => ({
    result,
    index,
    time: result.publishedAt ? Date.parse(result.publishedAt) : Number.NaN,
  }));
  const newest = Math.max(
    ...dated.map(({ time }) => time).filter(Number.isFinite),
  );

  return dated
    .map(({ result, index, time }) => {
      const ageDays = Number.isFinite(time) ? (newest - time) / DAY_MS : 0;
      const decay = Math.max(
        RECENCY_FLOOR,
        0.5 ** (ageDays / RECENCY_HALF_LIFE_DAYS),
      );
      return { result, rank: result._score * decay, time, index };
    })
    .sort(
      (a, b) =>
        b.rank - a.rank || (b.time || 0) - (a.time || 0) || a.index - b.index,
    )
    .map(({ result }) => result);
}
