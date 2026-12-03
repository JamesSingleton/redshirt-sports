import { team } from "./fixtures";

const { mockFetchPage, mockSearchPlayers, mockPublic } = vi.hoisted(() => ({
  mockFetchPage: vi.fn(),
  mockSearchPlayers: vi.fn(),
  mockPublic: vi.fn(),
}));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/sanity-fetch", () => ({ sanityFetchPage: mockFetchPage }));
vi.mock("@/lib/portal-data", () => ({ portalIsPublic: mockPublic }));
vi.mock("@redshirt-sports/db/queries", () => ({
  searchPublishedPlayers: mockSearchPlayers,
}));
vi.mock("@redshirt-sports/sanity/queries", () => ({
  searchEntitiesQuery: "searchEntitiesQuery",
}));

import {
  NO_ENTITIES,
  rankTeams,
  searchEntities,
} from "@/lib/search/search-entities";

const PUBLISHED = { perspective: "published", stega: false } as const;

const delawareState = team({
  _id: "school-dsu",
  name: "Delaware State University",
  shortName: "Delaware State",
  abbreviation: "DSU",
  nickname: "Hornets",
});
const delaware = team();

describe("rankTeams", () => {
  it("lifts a team whose name is exactly the search", () => {
    expect(rankTeams([delawareState, delaware], " Delaware ")).toEqual([
      delaware,
      delawareState,
    ]);
  });

  it("counts abbreviations, aliases and 'name nickname' as exact", () => {
    const etsu = team({
      _id: "etsu",
      shortName: null,
      name: "ETSU U",
      aliases: ["Bucs"],
    });
    expect(rankTeams([delaware, etsu], "bucs")[0]).toBe(etsu);
    expect(rankTeams([delawareState, delaware], "DEL")[0]).toBe(delaware);
    expect(rankTeams([delawareState, delaware], "delaware  blue hens")[0]).toBe(
      delaware,
    );
    const noNickname = team({
      _id: "x",
      shortName: null,
      name: "Xavier",
      nickname: null,
    });
    expect(rankTeams([delaware, noNickname], "xavier")[0]).toBe(noNickname);
  });

  it("keeps the query's order when nothing is exact", () => {
    expect(rankTeams([delawareState, delaware], "dela")).toEqual([
      delawareState,
      delaware,
    ]);
  });
});

describe("searchEntities", () => {
  beforeEach(() => {
    mockPublic.mockReturnValue(true);
    mockFetchPage.mockResolvedValue({
      data: { shortcuts: [], teams: [delawareState, delaware], people: [] },
    });
    mockSearchPlayers.mockResolvedValue([
      {
        id: 100007,
        slug: "darnell-okafor",
        firstName: "Darnell",
        lastName: "Okafor",
        suffix: "Jr.",
        sportSlug: "football",
        position: "QB",
      },
      {
        id: 100008,
        slug: "sam-lee",
        firstName: "Sam",
        lastName: "Lee",
        suffix: null,
        sportSlug: null,
        position: null,
      },
    ]);
  });
  afterEach(() => vi.clearAllMocks());

  it("asks nothing for an empty search", async () => {
    expect(
      await searchEntities({ term: "", textQuery: "", ...PUBLISHED }),
    ).toBe(NO_ENTITIES);
    expect(mockFetchPage).not.toHaveBeenCalled();
  });

  it("combines Sanity matches with published players", async () => {
    const result = await searchEntities({
      term: "Delaware",
      textQuery: "Delaware*",
      ...PUBLISHED,
    });

    expect(mockFetchPage).toHaveBeenCalledWith({
      query: "searchEntitiesQuery",
      params: { q: "Delaware*" },
      ...PUBLISHED,
    });
    expect(mockSearchPlayers).toHaveBeenCalledWith("Delaware", 6);
    expect(result.teams).toEqual([delaware, delawareState]);
    expect(result.players).toEqual([
      {
        id: 100007,
        name: "Darnell Okafor Jr.",
        path: "/players/darnell-okafor-100007",
        position: "QB",
        sport: "Football",
      },
      {
        id: 100008,
        name: "Sam Lee",
        path: "/players/sam-lee-100008",
        position: null,
        sport: null,
      },
    ]);
  });

  it("leaves players out while the portal is hidden or failing", async () => {
    mockPublic.mockReturnValue(false);
    const hidden = await searchEntities({
      term: "x",
      textQuery: "x*",
      ...PUBLISHED,
    });
    expect(hidden.players).toEqual([]);
    expect(mockSearchPlayers).not.toHaveBeenCalled();

    mockPublic.mockReturnValue(true);
    mockSearchPlayers.mockRejectedValueOnce(new Error("db down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await searchEntities({
      term: "x",
      textQuery: "x*",
      ...PUBLISHED,
    });
    expect(failed.players).toEqual([]);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
