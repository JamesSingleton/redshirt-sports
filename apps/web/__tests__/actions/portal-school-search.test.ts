const { mockPublic, mockLimit, mockHeaders, mockColleges, mockHighSchools } =
  vi.hoisted(() => ({
    mockPublic: vi.fn(),
    mockLimit: vi.fn(),
    mockHeaders: vi.fn(),
    mockColleges: vi.fn(),
    mockHighSchools: vi.fn(),
  }));

vi.mock("@/lib/portal-data", () => ({ portalIsPublic: mockPublic }));
vi.mock("@/server/ratelimit", () => ({
  portalSchoolSearchRatelimit: { limit: mockLimit },
}));
vi.mock("next/headers", () => ({ headers: mockHeaders }));
vi.mock("@redshirt-sports/db/queries", () => ({
  searchPortalSchools: mockColleges,
  searchHighSchools: mockHighSchools,
}));
vi.mock("@redshirt-sports/sanity/client", () => ({
  urlFor: (image: { asset: { _ref: string } }) => {
    if (image.asset._ref === "broken") throw new Error("bad image");
    const chain = {
      width: () => chain,
      height: () => chain,
      fit: () => chain,
      url: () => `https://cdn.example.test/${image.asset._ref}.png`,
    };
    return chain;
  },
}));

import {
  searchColleges,
  searchHighSchoolList,
} from "@/actions/portal-school-search";

describe("the report form's school searches", () => {
  beforeEach(() => {
    mockPublic.mockReturnValue(true);
    mockLimit.mockResolvedValue({ success: true });
    mockHeaders.mockResolvedValue(
      new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }),
    );
  });
  afterEach(() => vi.clearAllMocks());

  it("returns colleges with a small logo, and nothing more", async () => {
    mockColleges.mockResolvedValue([
      {
        id: "unr",
        name: "University of Nevada, Reno",
        shortName: "Nevada",
        image: { asset: { _ref: "image-unr" } },
        playerCount: 40,
      },
      { id: "short", name: null, shortName: "UNLV", image: null },
      {
        id: "broken",
        name: "Broken Logo",
        shortName: null,
        image: { asset: { _ref: "broken" } },
      },
      { id: "blank", name: null, shortName: null, image: null },
    ]);
    expect(await searchColleges("nev")).toEqual([
      {
        id: "unr",
        name: "University of Nevada, Reno",
        shortName: "Nevada",
        logoUrl: "https://cdn.example.test/image-unr.png",
      },
      { id: "short", name: "UNLV", shortName: "UNLV", logoUrl: null },
      { id: "broken", name: "Broken Logo", shortName: null, logoUrl: null },
    ]);
    expect(mockColleges).toHaveBeenCalledWith("nev", 8);
    expect(mockLimit).toHaveBeenCalledWith("ip:203.0.113.7");
  });

  it("returns high schools without editor-only counts", async () => {
    mockHighSchools.mockResolvedValue([
      {
        id: 3,
        name: "Bishop Gorman",
        city: "Las Vegas",
        state: "NV",
        playerCount: 12,
      },
    ]);
    expect(await searchHighSchoolList("bish")).toEqual([
      { id: 3, name: "Bishop Gorman", city: "Las Vegas", state: "NV" },
    ]);
  });

  it("caps how long a search can be", async () => {
    mockColleges.mockResolvedValue([]);
    await searchColleges("x".repeat(500));
    expect(mockColleges.mock.calls[0]![0]).toHaveLength(60);
  });

  it("answers nothing while the portal is hidden, over the limit, or for odd input", async () => {
    expect(await searchColleges({ q: "nev" })).toEqual([]);
    mockPublic.mockReturnValue(false);
    expect(await searchColleges("nev")).toEqual([]);
    mockPublic.mockReturnValue(true);
    mockLimit.mockResolvedValue({ success: false });
    expect(await searchHighSchoolList("bish")).toEqual([]);
    expect(mockColleges).not.toHaveBeenCalled();
    expect(mockHighSchools).not.toHaveBeenCalled();
  });

  it("keeps searching when the limiter is down", async () => {
    mockLimit.mockRejectedValue(new Error("redis down"));
    mockHeaders.mockResolvedValue(new Headers());
    mockHighSchools.mockResolvedValue([]);
    expect(await searchHighSchoolList("bish")).toEqual([]);
    expect(mockHighSchools).toHaveBeenCalled();
    expect(mockLimit).toHaveBeenCalledWith("ip:unknown");
  });
});
