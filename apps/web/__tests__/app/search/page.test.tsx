import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

const {
  mockSanityFetchPage,
  mockGetDynamicFetchOptions,
  mockGetPageMetadata,
  mockSearchEntities,
} = vi.hoisted(() => ({
  mockSearchEntities: vi.fn(),
  mockSanityFetchPage: vi.fn(),
  mockGetDynamicFetchOptions: vi
    .fn()
    .mockResolvedValue({ perspective: "published", stega: false }),
  mockGetPageMetadata: vi.fn(() => ({ title: "Search Results" })),
}));

vi.mock("@/lib/draft-cache", () => ({
  draftAwareSearchParamsPage: (
    searchParams: Promise<Record<string, string>>,
    _fallback: unknown,
    render: (
      resolved: Record<string, string>,
      options: { perspective: string; stega: boolean },
    ) => Promise<unknown>,
  ) =>
    searchParams.then((resolved) =>
      render(resolved, { perspective: "published", stega: false }),
    ),
}));

vi.mock("@/lib/sanity-fetch", () => ({
  sanityFetchPage: mockSanityFetchPage,
}));

vi.mock("@redshirt-sports/sanity/live", () => ({
  PUBLISHED_FETCH_OPTIONS: {
    perspective: "published",
    stega: false,
  },
  getDynamicFetchOptions: mockGetDynamicFetchOptions,
}));

vi.mock("@redshirt-sports/sanity/queries", () => ({
  searchQuery: "searchQuery",
  searchNewestQuery: "searchNewestQuery",
}));

vi.mock("@/lib/global-seo-settings", () => ({
  getPageMetadata: mockGetPageMetadata,
}));

vi.mock("@/components/sanity-image", () => ({
  __esModule: true,
  default: () => <span data-testid="image" />,
}));

vi.mock("@/components/search/search-analytics", () => ({
  SearchAnalytics: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/lib/search/search-entities", () => ({
  NO_ENTITIES: { shortcuts: [], teams: [], players: [], people: [] },
  searchEntities: mockSearchEntities,
}));

vi.mock("@/components/search/search-entity-sections", () => ({
  SearchEntitySections: ({
    entities,
  }: {
    entities: { teams: { name: string }[] };
  }) => (
    <div data-testid="entities">
      {entities.teams.map((team) => team.name).join(",")}
    </div>
  ),
}));

vi.mock("@/components/pagination-controls", () => ({
  __esModule: true,
  default: () => <nav data-testid="pagination" />,
}));

import SearchPage, { generateMetadata } from "@/app/search/page";

function post(id: string, overrides: Record<string, unknown> = {}) {
  return {
    _id: id,
    _score: 1,
    title: `Story ${id}`,
    excerpt: null,
    publishedAt: "2026-01-01T00:00:00.000Z",
    storyType: "news",
    image: null,
    slug: `story-${id}`,
    authors: [{ name: "Writer" }],
    sportTitle: "Football",
    ...overrides,
  };
}

async function renderPage(params: Record<string, string>) {
  const page = await SearchPage({ searchParams: Promise.resolve(params) });
  render(page as ReactNode);
}

describe("SearchPage", () => {
  beforeEach(() => {
    mockSanityFetchPage.mockReset();
    mockSearchEntities.mockReset();
    mockSearchEntities.mockResolvedValue({
      shortcuts: [],
      teams: [],
      players: [],
      people: [],
    });
  });

  it("generateMetadata calls getPageMetadata with noIndex", async () => {
    await generateMetadata();
    expect(mockGetPageMetadata).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "/search", noIndex: true }),
      "published",
    );
  });

  it("asks for a search without one and fetches nothing", async () => {
    await renderPage({});

    expect(screen.getByRole("heading", { name: "Search" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByText(/Search for teams, players/)).toBeInTheDocument();
    expect(mockSanityFetchPage).not.toHaveBeenCalled();
  });

  it("sends the term as a text query and lists results by rank and recency", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: {
        posts: [
          post("old", { _score: 10, publishedAt: "2022-01-01T00:00:00.000Z" }),
          post("new", { _score: 10, publishedAt: "2026-01-01T00:00:00.000Z" }),
        ],
        totalPosts: 2,
      },
    });

    await renderPage({ q: "VMI" });

    expect(mockSanityFetchPage).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "searchQuery",
        params: { q: "VMI*", storyType: "" },
      }),
    );
    const titles = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual(["Story new", "Story old"]);
    expect(screen.getByText("2 stories for “VMI”")).toBeInTheDocument();
    expect(screen.getAllByText("Football · News")).toHaveLength(2);
  });

  it("lists a format when the search is only a format word", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: {
        posts: [post("1", { storyType: "game-preview" })],
        totalPosts: 1,
      },
    });

    await renderPage({ q: "previews" });

    expect(mockSanityFetchPage).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { q: "", storyType: "game-preview" },
      }),
    );
    expect(screen.getByRole("link", { name: "Game Preview" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute(
      "href",
      "/search?q=previews&type=all",
    );
  });

  it("pages newest-first results in the query", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: {
        posts: Array.from({ length: 12 }, (_, i) => post(String(i))),
        totalPosts: 30,
      },
    });

    await renderPage({ q: "alabama", sort: "newest", page: "2" });

    expect(mockSanityFetchPage).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "searchNewestQuery",
        params: { q: "alabama*", storyType: "", from: 12, to: 24 },
      }),
    );
    expect(screen.getByTestId("pagination")).toBeInTheDocument();
  });

  it("suggests next steps when nothing matches", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: { posts: [], totalPosts: 0 },
    });

    await renderPage({ q: "zzzz", type: "opinion" });

    expect(screen.getByText("No stories found.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Search every type of story" }),
    ).toHaveAttribute("href", "/search?q=zzzz&type=all");
  });

  it("filters by format alone, and links back to no filter", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: { posts: [post("1")], totalPosts: 1 },
    });

    await renderPage({
      type: "news",
      sort: ["newest", "relevance"],
    } as unknown as Record<string, string>);

    expect(mockSanityFetchPage).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "searchNewestQuery",
        params: expect.objectContaining({ q: "", storyType: "news" }),
      }),
    );
    expect(screen.getByText("1 story")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute(
      "href",
      "/search?sort=newest",
    );
  });

  it("offers no format reset when no format was picked", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: { posts: [], totalPosts: 0 },
    });

    await renderPage({ q: "zzzz" });

    expect(screen.getByText("No stories found.")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Search every type of story" }),
    ).not.toBeInTheDocument();
  });

  it("searches a format word as text when the filter is turned off", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: { posts: [post("1")], totalPosts: 1 },
    });

    await renderPage({ q: "previews", type: "all" });

    expect(mockSanityFetchPage).toHaveBeenCalledWith(
      expect.objectContaining({ params: { q: "previews*", storyType: "" } }),
    );
  });

  it("links a bare format filter back to an empty search", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: { posts: [post("1")], totalPosts: 1 },
    });

    await renderPage({ type: "news" });

    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute(
      "href",
      "/search",
    );
  });

  it("shows matching teams above the first page of stories", async () => {
    mockSearchEntities.mockResolvedValue({
      shortcuts: [],
      teams: [{ name: "Virginia Military Institute" }],
      players: [],
      people: [],
    });
    mockSanityFetchPage.mockResolvedValue({
      data: { posts: [], totalPosts: 0 },
    });

    await renderPage({ q: "VMI" });

    expect(mockSearchEntities).toHaveBeenCalledWith({
      term: "VMI",
      textQuery: "VMI*",
      perspective: "published",
      stega: false,
    });
    expect(screen.getByTestId("entities")).toHaveTextContent(
      "Virginia Military Institute",
    );
    expect(
      screen.getByRole("heading", { name: "Stories" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No stories found.")).toBeInTheDocument();
    expect(screen.queryByText(/Check the spelling/)).not.toBeInTheDocument();
  });

  it("leaves teams off later pages and filtered searches", async () => {
    mockSanityFetchPage.mockResolvedValue({
      data: { posts: [post("1")], totalPosts: 1 },
    });

    await renderPage({ q: "VMI", page: "2" });
    await renderPage({ q: "VMI", type: "news" });

    expect(mockSearchEntities).not.toHaveBeenCalled();
  });
});
