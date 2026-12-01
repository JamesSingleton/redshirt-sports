import type { FilmSite } from "./constants";

/** Hosts we link film on, each with its subdomains. */
const HOSTS: [host: string, site: FilmSite][] = [
  ["hudl.com", "hudl"],
  ["youtube.com", "youtube"],
  ["youtu.be", "youtube"],
  ["x.com", "x"],
  ["twitter.com", "x"],
  ["instagram.com", "instagram"],
  ["maxpreps.com", "maxpreps"],
  ["vimeo.com", "vimeo"],
];

export type ParsedFilmUrl =
  | { ok: true; url: string; site: FilmSite }
  | { ok: false; error: string };

/**
 * A film link an editor or submitter pasted: https, on a site we link to, with
 * a path (a bare home page isn't film). Returns the trimmed URL and its site.
 */
export function parseFilmUrl(input: string): ParsedFilmUrl {
  const text = input.trim();
  if (text.length > 500) {
    return { ok: false, error: "Film link must be 500 characters or fewer." };
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: "Film link must be a full https:// address." };
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    return { ok: false, error: "Film link must start with https://" };
  }
  const host = url.hostname.toLowerCase();
  const match = HOSTS.find(
    ([known]) => host === known || host.endsWith(`.${known}`),
  );
  if (!match) {
    return {
      ok: false,
      error: "Film must be on Hudl, YouTube, X, Instagram, MaxPreps, or Vimeo.",
    };
  }
  if (url.pathname === "/" || url.pathname === "") {
    return { ok: false, error: "Link to the video itself, not the site." };
  }
  return { ok: true, url: text, site: match[1] };
}
