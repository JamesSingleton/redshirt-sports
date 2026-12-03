const { mockLimit, mockEntities, mockFetchPage } = vi.hoisted(() => ({
  mockLimit: vi.fn(),
  mockEntities: vi.fn(),
  mockFetchPage: vi.fn(),
}));

vi.mock("@/server/ratelimit", () => ({
  searchRatelimit: { limit: mockLimit },
}));
vi.mock("@/lib/search/search-entities", () => ({
  searchEntities: mockEntities,
}));
vi.mock("@/lib/sanity-fetch", () => ({ sanityFetchPage: mockFetchPage }));
vi.mock("@redshirt-sports/sanity/queries", () => ({
  postsSearchQuery: "postsSearchQuery",
}));

import { GET } from "@/app/api/search/route";

const get = (query: string) =>
  GET(new Request(`https://www.redshirtsports.com/api/search${query}`));

describe("search API", () => {
  beforeEach(() => {
    mockLimit.mockResolvedValue({ success: true });
    mockEntities.mockResolvedValue({
      shortcuts: [],
      teams: [],
      players: [],
      people: [
        {
          _id: "a",
          name: "James Singleton",
          slug: "james-singleton",
          image: {},
        },
      ],
    });
    mockFetchPage.mockResolvedValue({ data: [] });
  });
  afterEach(() => vi.clearAllMocks());

  it("returns grouped published suggestions, cached briefly", async () => {
    const res = await get("?q=%20james%20");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      groups: [
        {
          type: "person",
          title: "Writers",
          items: [
            {
              id: "a",
              type: "person",
              label: "James Singleton",
              detail: "Writer",
              href: "/people/james-singleton",
            },
          ],
        },
      ],
    });
    expect(mockEntities).toHaveBeenCalledWith({
      term: "james",
      textQuery: "james*",
      perspective: "published",
      stega: false,
    });
    expect(mockFetchPage).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { q: "james*" },
        perspective: "published",
      }),
    );
    expect(res.headers.get("cache-control")).toContain("s-maxage=60");
  });

  it("answers an empty search without querying", async () => {
    expect(await (await get("?q=%22-%22")).json()).toEqual({ groups: [] });
    expect(await (await get("")).json()).toEqual({ groups: [] });
    expect(mockLimit).not.toHaveBeenCalled();
    expect(mockEntities).not.toHaveBeenCalled();
  });

  it("rate limits, failing open when the limiter is down", async () => {
    mockLimit.mockResolvedValueOnce({ success: false });
    expect((await get("?q=vmi")).status).toBe(429);

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockLimit.mockRejectedValueOnce(new Error("redis down"));
    expect((await get("?q=vmi")).status).toBe(200);
    warn.mockRestore();
  });
});
