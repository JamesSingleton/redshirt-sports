import type { SearchEntities, SearchTeam } from "@/lib/search/search-entities";

export function team(overrides: Partial<SearchTeam> = {}): SearchTeam {
  return {
    _id: "school-del",
    name: "University of Delaware",
    shortName: "Delaware",
    abbreviation: "DEL",
    nickname: "Blue Hens",
    aliases: null,
    slug: "delaware-blue-hens",
    image: {} as SearchTeam["image"],
    conference: { name: "Conference USA", shortName: "CUSA" },
    ...overrides,
  };
}

export const entities: SearchEntities = {
  shortcuts: [
    {
      _id: "shortcut-bracket",
      title: "FCS Playoff Bracket",
      description: "Pick every game",
      path: "/college/football/playoffs/fcs",
    },
  ],
  teams: [team()],
  players: [
    {
      id: 100007,
      name: "Darnell Okafor",
      path: "/players/darnell-okafor-100007",
      position: "QB",
      sport: "Football",
    },
  ],
  people: [
    {
      _id: "author-1",
      name: "James Singleton",
      slug: "james-singleton",
      image: {} as SearchEntities["people"][number]["image"],
    },
  ],
};
