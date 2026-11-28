/** A LIKE pattern matching `term` anywhere, with its own wildcards escaped. */
export const likeContains = (term: string) =>
  `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
