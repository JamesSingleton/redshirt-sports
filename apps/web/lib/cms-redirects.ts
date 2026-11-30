export type CmsRedirectRow = {
  source: { current: string };
  destination: { current: string };
  permanent?: boolean;
};

/**
 * One leading slash, then no backslash or whitespace. A second slash makes
 * "//host" protocol-relative, and browsers read "\" as "/".
 */
const SITE_PATH = /^\/(?![/\\])[^\s\\]*$/;

/** Next reads a redirect source as a path-to-regexp pattern; editors mean a literal path. */
const SOURCE_PATTERN_CHARS = /[:*?+(){}]/;

/** Sanity redirect documents that are safe to hand to Next as redirects. */
export function toCmsRedirects(rows: CmsRedirectRow[]) {
  return rows
    .filter(
      ({ source, destination }) =>
        SITE_PATH.test(source.current) &&
        !SOURCE_PATTERN_CHARS.test(source.current) &&
        SITE_PATH.test(destination.current),
    )
    .map((row) => ({
      source: row.source.current,
      destination: row.destination.current,
      permanent: row.permanent === true,
    }));
}
