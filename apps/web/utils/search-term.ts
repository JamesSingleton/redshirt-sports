import type { StoryType } from "@redshirt-sports/sanity/story-types";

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

/**
 * The term as a GROQ `text::query()` string: whole words, the last one a
 * prefix so "delaw" finds Delaware. Quotes, wildcards and leading hyphens are
 * dropped, so what someone types is never read as query syntax (a pasted
 * "Cincinnati-Nebraska" would otherwise exclude Nebraska).
 */
export function toTextQuery(term: string): string {
  const words = term
    .replace(/["*]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^-+/, ""))
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (words.length === 0) return "";
  return `${words.join(" ")}*`;
}

/**
 * Words that, typed on their own, ask for every story of one format:
 * "previews" means game previews, not articles containing "preview".
 */
const STORY_TYPE_WORDS: Record<string, StoryType> = {
  preview: "game-preview",
  previews: "game-preview",
  "game preview": "game-preview",
  "game previews": "game-preview",
  recap: "game-recap",
  recaps: "game-recap",
  "game recap": "game-recap",
  "game recaps": "game-recap",
  analysis: "analysis",
  opinion: "opinion",
  opinions: "opinion",
  prediction: "predictions",
  predictions: "predictions",
  picks: "predictions",
  explainer: "explainer",
  explainers: "explainer",
  notebook: "notebook",
  notebooks: "notebook",
  feature: "feature",
  features: "feature",
  interview: "interview",
  interviews: "interview",
  "q&a": "interview",
};

/** The story format a term asks for when the whole term names one. */
export function storyTypeForTerm(term: string): StoryType | undefined {
  return STORY_TYPE_WORDS[term.trim().toLowerCase().replace(/\s+/g, " ")];
}
