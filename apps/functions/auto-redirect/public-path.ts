/**
 * The site path a document's slug is served at. Leading slashes and
 * backslashes are collapsed to one "/", so a slug like "//host" can never
 * become a protocol-relative (off-site) redirect.
 */
export function toPublicPath(documentType: string, slug: string): string {
  const segment = slug.replace(/^[/\\]+/, "");

  switch (documentType) {
    case "author":
      return `/people/${segment}`;
    case "school":
      return `/college/teams/${segment}`;
    default:
      return `/${segment}`;
  }
}
