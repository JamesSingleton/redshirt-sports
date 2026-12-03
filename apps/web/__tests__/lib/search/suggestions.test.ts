import { NO_ENTITIES } from "@/lib/search/search-entities";
import { buildSuggestions } from "@/lib/search/suggestions";
import { entities, team } from "./fixtures";

vi.mock("@/lib/search/search-entities", () => ({
  NO_ENTITIES: { shortcuts: [], teams: [], players: [], people: [] },
}));

const article = (id: string, overrides = {}) => ({
  _id: id,
  _score: 1,
  title: `Story ${id}`,
  slug: `story-${id}`,
  publishedAt: "2026-11-01T00:00:00.000Z",
  sportTitle: "Football",
  ...overrides,
});

describe("buildSuggestions", () => {
  it("orders pages, teams, players, writers, then stories", () => {
    const groups = buildSuggestions(entities, [article("1")]);

    expect(groups.map((group) => group.title)).toEqual([
      "Go to",
      "Teams",
      "Players",
      "Writers",
      "Stories",
    ]);
    expect(groups.flatMap((group) => group.items)).toEqual([
      {
        id: "shortcut-bracket",
        type: "shortcut",
        label: "FCS Playoff Bracket",
        detail: "Pick every game",
        href: "/college/football/playoffs/fcs",
      },
      {
        id: "school-del",
        type: "team",
        label: "Delaware",
        detail: "Blue Hens · CUSA",
        href: "/college/teams/delaware-blue-hens",
      },
      {
        id: "100007",
        type: "player",
        label: "Darnell Okafor",
        detail: "QB · Football",
        href: "/players/darnell-okafor-100007",
      },
      {
        id: "author-1",
        type: "person",
        label: "James Singleton",
        detail: "Writer",
        href: "/people/james-singleton",
      },
      {
        id: "1",
        type: "article",
        label: "Story 1",
        detail: "Football",
        href: "/story-1",
      },
    ]);
  });

  it("caps each group, drops empty ones and stories without a URL", () => {
    const groups = buildSuggestions(
      {
        ...NO_ENTITIES,
        teams: Array.from({ length: 6 }, (_, i) =>
          team({
            _id: `t${i}`,
            shortName: null,
            nickname: null,
            conference:
              i === 0
                ? { name: "Big Sky", shortName: null as unknown as string }
                : null,
          }),
        ),
        players: [
          {
            id: 1,
            name: "No Details",
            path: "/players/x-1",
            position: null,
            sport: null,
          },
        ],
      },
      [
        ...Array.from({ length: 7 }, (_, i) => article(String(i))),
        article("no-url", { slug: null }),
      ],
    );

    expect(groups.map((group) => [group.type, group.items.length])).toEqual([
      ["team", 4],
      ["player", 1],
      ["article", 5],
    ]);
    expect(groups[0]?.items[0]).toMatchObject({
      label: "University of Delaware",
      detail: "Big Sky",
    });
    expect(groups[0]?.items[1]?.detail).toBeNull();
    expect(groups[1]?.items[0]?.detail).toBeNull();
    expect(groups[2]?.items.some((item) => item.id === "no-url")).toBe(false);
  });
});
