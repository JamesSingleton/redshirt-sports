/**
 * Highest page a listing will request. Far past any real archive; it bounds
 * the slice offset and the number of distinct cache entries a caller can create.
 */
export const MAX_PAGE_INDEX = 500;

export function validatePageIndex(page: string | string[] | undefined): number {
  if (!page) return 1;

  const pageStr = Array.isArray(page) ? page[0] : page;
  const parsed = parseInt(pageStr ?? "1", 10);
  if (Number.isNaN(parsed) || parsed < 1) return 1;

  return Math.min(parsed, MAX_PAGE_INDEX);
}
