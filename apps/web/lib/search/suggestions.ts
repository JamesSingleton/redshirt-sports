import type { SearchEntities } from "@/lib/search/search-entities";
import { rankSearchResults } from "@/utils/search-rank";

export type SuggestionType =
  | "shortcut"
  | "team"
  | "player"
  | "person"
  | "article";

export type Suggestion = {
  id: string;
  type: SuggestionType;
  label: string;
  /** Second line: conference, position, sport. */
  detail: string | null;
  href: string;
};

export type SuggestionGroup = {
  type: SuggestionType;
  title: string;
  items: Suggestion[];
};

type ArticleMatch = {
  _id: string;
  _score: number;
  title: string;
  slug: string | null;
  publishedAt: string | null;
  sportTitle: string | null;
};

/** How many of each kind the typeahead shows, in the order it shows them. */
const GROUPS: { type: SuggestionType; title: string; limit: number }[] = [
  { type: "shortcut", title: "Go to", limit: 2 },
  { type: "team", title: "Teams", limit: 4 },
  { type: "player", title: "Players", limit: 3 },
  { type: "person", title: "Writers", limit: 2 },
  { type: "article", title: "Stories", limit: 5 },
];

/** Typeahead groups, teams and pages before stories, empty groups left out. */
export function buildSuggestions(
  entities: SearchEntities,
  articles: ArticleMatch[],
): SuggestionGroup[] {
  const items: Record<SuggestionType, Suggestion[]> = {
    shortcut: entities.shortcuts.map((shortcut) => ({
      id: shortcut._id,
      type: "shortcut",
      label: shortcut.title,
      detail: shortcut.description,
      href: shortcut.path,
    })),
    team: entities.teams.map((team) => ({
      id: team._id,
      type: "team",
      label: team.shortName ?? team.name,
      detail:
        [team.nickname, team.conference?.shortName ?? team.conference?.name]
          .filter(Boolean)
          .join(" · ") || null,
      href: `/college/teams/${team.slug}`,
    })),
    player: entities.players.map((player) => ({
      id: String(player.id),
      type: "player",
      label: player.name,
      detail:
        [player.position, player.sport].filter(Boolean).join(" · ") || null,
      href: player.path,
    })),
    person: entities.people.map((person) => ({
      id: person._id,
      type: "person",
      label: person.name,
      detail: "Writer",
      href: `/people/${person.slug}`,
    })),
    article: rankSearchResults(articles)
      .filter((article) => article.slug)
      .map((article) => ({
        id: article._id,
        type: "article",
        label: article.title,
        detail: article.sportTitle,
        href: `/${article.slug}`,
      })),
  };

  return GROUPS.map(({ type, title, limit }) => ({
    type,
    title,
    items: items[type].slice(0, limit),
  })).filter((group) => group.items.length > 0);
}
