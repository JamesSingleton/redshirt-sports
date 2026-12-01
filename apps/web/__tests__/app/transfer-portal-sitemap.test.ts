const { mockPublic, mockRecruiting, mockCycles } = vi.hoisted(() => ({
  mockPublic: vi.fn(),
  mockRecruiting: vi.fn(),
  mockCycles: vi.fn(),
}));

vi.mock("@/lib/get-base-url", () => ({
  getBaseUrl: () => "https://redshirtsports.com/",
}));
vi.mock("@/lib/portal-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/portal-data")>()),
  portalIsPublic: mockPublic,
  recruitingIsPublic: mockRecruiting,
  getCachedPortalCycles: mockCycles,
}));

import sitemap from "@/app/transfer-portal/sitemap";

describe("transfer portal sitemap", () => {
  afterEach(() => vi.clearAllMocks());

  it("is empty while the portal is hidden", async () => {
    mockPublic.mockReturnValue(false);
    expect(await sitemap()).toEqual([]);
    expect(mockCycles).not.toHaveBeenCalled();
  });

  it("lists each sport's tracker and its past cycles", async () => {
    mockPublic.mockReturnValue(true);
    mockCycles.mockImplementation(async (sport: string) =>
      sport === "football"
        ? { cycles: [2027, 2026, 2025], current: 2027 }
        : { cycles: [], current: 2027 },
    );
    const entries = await sitemap();
    expect(entries).toEqual([
      {
        url: "https://redshirtsports.com/transfer-portal",
        changeFrequency: "daily",
        priority: 0.9,
      },
      {
        url: "https://redshirtsports.com/college/football/transfer-portal",
        changeFrequency: "daily",
        priority: 0.8,
      },
      {
        url: "https://redshirtsports.com/college/football/transfer-portal/2026",
        changeFrequency: "yearly",
        priority: 0.5,
      },
      {
        url: "https://redshirtsports.com/college/football/transfer-portal/2025",
        changeFrequency: "yearly",
        priority: 0.5,
      },
      {
        url: "https://redshirtsports.com/college/mens-basketball/transfer-portal",
        changeFrequency: "daily",
        priority: 0.8,
      },
      {
        url: "https://redshirtsports.com/college/womens-basketball/transfer-portal",
        changeFrequency: "daily",
        priority: 0.8,
      },
    ]);
  });

  it("adds the recruiting tracker once recruiting is public", async () => {
    mockPublic.mockReturnValue(true);
    mockRecruiting.mockReturnValue(true);
    mockCycles.mockImplementation(async (sport: string, kind: string) =>
      sport === "football" && kind === "high_school"
        ? { cycles: [2027, 2026], current: 2027 }
        : { cycles: [], current: 2027 },
    );
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain(
      "https://redshirtsports.com/college/football/recruiting",
    );
    expect(urls).toContain(
      "https://redshirtsports.com/college/football/recruiting/2026",
    );
    expect(mockCycles).toHaveBeenCalledWith("football", "high_school");
  });
});
