import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement, ReactNode } from "react";

import { wireData, wireRow } from "../helpers/portal-wire";

const { mockPublic, mockHub, mockFetch, mockGetPageMetadata } = vi.hoisted(
  () => ({
    mockPublic: vi.fn(),
    mockHub: vi.fn(),
    mockFetch: vi.fn(),
    mockGetPageMetadata: vi.fn((input: unknown) => input),
  }),
);

vi.mock("@/lib/get-base-url", () => ({
  getBaseUrl: () => "https://redshirtsports.com/",
}));
vi.mock("@/lib/portal-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/portal-data")>()),
  portalIsPublic: mockPublic,
}));
vi.mock("@/lib/portal-hub", () => ({ getPortalHubData: mockHub }));
vi.mock("@/lib/sanity-fetch", () => ({ sanityFetchPage: mockFetch }));
vi.mock("@/lib/global-seo-settings", () => ({
  getPageMetadata: mockGetPageMetadata,
}));
vi.mock("@redshirt-sports/sanity/live", () => ({
  getDynamicFetchOptions: async () => ({ perspective: "published" }),
}));
vi.mock("@redshirt-sports/sanity/queries", () => ({
  queryPortalNews: "PORTAL_NEWS",
}));
vi.mock("@/lib/draft-cache", () => ({
  draftAwareSearchParamsPage: (
    searchParams: Promise<unknown>,
    _fallback: ReactNode,
    render: (resolved: unknown, options: unknown) => Promise<ReactNode>,
  ) =>
    searchParams.then((resolved) =>
      render(resolved, { perspective: "published", stega: false }),
    ),
}));
vi.mock("@/components/json-ld", () => ({
  JsonLdScript: ({ data, id }: { data: unknown; id: string }) => (
    <script type="application/ld+json" id={id}>
      {JSON.stringify(data)}
    </script>
  ),
}));
vi.mock("@/components/news/news-archive-river", () => ({
  NewsArchiveRiver: (props: {
    posts: { title: string }[];
    pageIndex: number;
    totalPages: number;
  }) => (
    <div
      data-testid="river"
      data-page={props.pageIndex}
      data-pages={props.totalPages}
    >
      {props.posts.map((post) => post.title).join("|")}
    </div>
  ),
}));
vi.mock("@/components/pagination-controls", () => ({
  default: ({ totalPosts }: { totalPosts: number }) => (
    <div data-testid="pagination" data-total={totalPosts} />
  ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    prefetch: _prefetch,
    ...rest
  }: {
    children: ReactNode;
    href: string;
    prefetch?: boolean;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import TransferPortalHubPage, {
  generateMetadata,
} from "@/app/transfer-portal/page";
import { PortalHubSkeleton } from "@/components/portal/hub-page";

const page = (value?: string) => ({
  searchParams: Promise.resolve(value ? { page: value } : {}),
});
const content = (value?: string) =>
  TransferPortalHubPage(page(value)) as unknown as Promise<ReactElement>;

const wire = wireData([]);
const hub = {
  sports: [
    {
      sport: "football",
      cycleYear: 2027,
      counts: {
        all: 1240,
        announced: 6,
        entered: 1200,
        committed: 30,
        withdrawn: 4,
      },
      latest: [
        {
          sport: "football",
          wire,
          row: wireRow({ eventId: 9, firstName: "Dee", lastName: "Fox" }),
        },
      ],
    },
    {
      sport: "mens-basketball",
      cycleYear: 2027,
      counts: { all: 0, announced: 0, entered: 0, committed: 0, withdrawn: 0 },
      latest: [],
    },
  ],
  moves: [
    {
      sport: "football",
      wire,
      row: wireRow({
        eventId: 1,
        position: "QB",
        status: "committed",
        destination: { schoolId: "boise" },
      }),
    },
    {
      sport: "mens-basketball",
      wire,
      row: wireRow({ eventId: 2, firstName: "Ann", lastName: "Lee" }),
    },
    {
      sport: "football",
      wire,
      row: wireRow({
        eventId: 3,
        firstName: "Bo",
        lastName: "Cole",
        status: "withdrawn",
        origin: {},
      }),
    },
    {
      sport: "football",
      wire,
      row: wireRow({
        eventId: 4,
        firstName: "Cy",
        lastName: "Ray",
        origin: {},
      }),
    },
  ],
};
const stories = (count: number, total = count) => ({
  data: {
    posts: Array.from({ length: count }, (_, i) => ({
      _id: `p${i}`,
      title: `Story ${i}`,
      slug: `story-${i}`,
    })),
    totalPosts: total,
  },
});

describe("transfer portal hub", () => {
  beforeEach(() => {
    mockPublic.mockReturnValue(true);
    mockHub.mockResolvedValue(hub);
    mockFetch.mockResolvedValue(stories(2));
  });
  afterEach(() => vi.clearAllMocks());

  it("is a real 404 while the portal is hidden", async () => {
    mockPublic.mockReturnValue(false);
    expect(() => TransferPortalHubPage(page())).toThrow("NEXT_NOT_FOUND");
    expect(await generateMetadata(page())).toEqual({});
  });

  it("titles and canonicalizes each page of stories", async () => {
    expect(await generateMetadata(page())).toMatchObject({
      title: "College Transfer Portal: News and Latest Moves",
      slug: "/transfer-portal",
    });
    expect(await generateMetadata(page("3"))).toMatchObject({
      title: "College Transfer Portal: News and Latest Moves - Page 3",
      slug: "/transfer-portal?page=3",
    });
    expect(await generateMetadata(page("junk"))).toMatchObject({
      slug: "/transfer-portal",
    });
  });

  it("shows each sport's tracker in a tab with this cycle's counts", async () => {
    render(await content());
    expect(
      screen.getByRole("heading", { level: 1, name: "Transfer Portal" }),
    ).toBeInTheDocument();
    const trackers = screen.getByRole("region", { name: /Trackers/ });
    expect(
      within(trackers)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Football", "Men's BB"]);
    const panel = within(trackers).getByRole("tabpanel");
    // Entered leaves out the six who have only announced.
    expect(panel).toHaveTextContent("Entered1,234");
    expect(panel).toHaveTextContent("In portal1,200");
    expect(panel).toHaveTextContent("Plus 6 announced who aren't in yet.");
    expect(
      within(panel).getByRole("link", { name: "Dee Fox" }),
    ).toHaveAttribute("href", "/players/jalen-brooks-100009");
    expect(
      within(panel).getByRole("link", { name: /2027 Football tracker/ }),
    ).toHaveAttribute("href", "/college/football/transfer-portal");
  });

  it("lists the latest moves on the wire, linking to each player", async () => {
    render(await content());
    const moves = screen.getByRole("region", { name: "Portal wire" });
    expect(
      within(moves).getByRole("link", { name: "Jalen Brooks" }),
    ).toHaveAttribute("href", "/players/jalen-brooks-100001");
    expect(within(moves).getAllByText("Football")).toHaveLength(3);
    expect(within(moves).getByText("Men's Basketball")).toBeInTheDocument();
    // Read out for screen readers, where the logos say it visually.
    expect(
      within(moves).getByText(", Montana to Boise State University"),
    ).toBeInTheDocument();
    expect(
      within(moves).getByText(", Montana to undecided"),
    ).toBeInTheDocument();
    expect(
      within(moves).getByText(", returning to previous school"),
    ).toBeInTheDocument();
    expect(
      within(moves).getByText(", undisclosed to undecided"),
    ).toBeInTheDocument();
    expect(
      within(moves).getByRole("link", { name: /Every football move/ }),
    ).toHaveAttribute("href", "/college/football/transfer-portal");
  });

  it("shows portal stories and describes them in JSON-LD", async () => {
    const { container } = render(await content());
    expect(mockFetch).toHaveBeenCalledWith({
      query: "PORTAL_NEWS",
      params: { from: 0, to: 12 },
      perspective: "published",
      stega: false,
    });
    // Two stories: both featured, nothing left for the list.
    const featured = screen.getByRole("region", { name: "Featured stories" });
    expect(
      within(featured).getByRole("heading", { level: 2, name: "Story 0" }),
    ).toBeInTheDocument();
    expect(
      within(featured).getByRole("heading", { level: 3, name: "Story 1" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("river")).toBeNull();
    expect(screen.queryByTestId("pagination")).toBeNull();
    const ld = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!
        .textContent!,
    );
    expect(ld).toMatchObject({
      "@type": "CollectionPage",
      url: "https://redshirtsports.com/transfer-portal",
      mainEntity: { numberOfItems: 2 },
    });
    expect(
      ld.breadcrumb.itemListElement.map((item: { name: string }) => item.name),
    ).toEqual(["Home", "Transfer Portal"]);
  });

  it("features three stories on page 1 and lists the rest", async () => {
    mockFetch.mockResolvedValueOnce(stories(5));
    render(await content());
    expect(screen.getByTestId("river")).toHaveTextContent("Story 3|Story 4");
  });

  it("pages through stories and 404s past the end", async () => {
    mockFetch.mockResolvedValueOnce(stories(12, 30));
    const { container } = render(await content("2"));
    expect(mockFetch).toHaveBeenCalledWith(
      expect.objectContaining({ params: { from: 12, to: 24 } }),
    );
    // Later pages feature nothing: every story is in the list.
    expect(
      screen.queryByRole("region", { name: "Featured stories" }),
    ).toBeNull();
    expect(screen.getByTestId("river")).toHaveAttribute("data-pages", "3");
    expect(screen.getByTestId("pagination")).toHaveAttribute(
      "data-total",
      "30",
    );
    expect(
      JSON.parse(
        container.querySelector('script[type="application/ld+json"]')!
          .textContent!,
      ).url,
    ).toBe("https://redshirtsports.com/transfer-portal?page=2");

    mockFetch.mockResolvedValueOnce(stories(0));
    await expect(content("9")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("says so when there's nothing yet", async () => {
    mockHub.mockResolvedValueOnce({ sports: [], moves: [] });
    mockFetch.mockResolvedValueOnce({ data: null });
    render(await content());
    // No stories: no story sections, the wire takes the page.
    expect(
      screen.queryByRole("region", { name: "Featured stories" }),
    ).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Portal stories" }),
    ).toBeNull();
    expect(
      screen.getByText("No moves reported yet this cycle."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Trackers/ })).toBeNull();

    // Posts without a total: the count falls back to what came back.
    mockFetch.mockResolvedValueOnce({ data: { posts: stories(4).data.posts } });
    render(await content());
    expect(screen.getByTestId("river")).toHaveAttribute("data-pages", "1");
  });

  it("bylines stories with whatever they have, and fills each tracker tab", async () => {
    const story = (id: number, extra: object) => ({
      _id: `s${id}`,
      title: `Story ${id}`,
      slug: `story-${id}`,
      ...extra,
    });
    mockFetch.mockResolvedValueOnce({
      data: {
        posts: [
          story(0, {
            excerpt: "The lead.",
            authors: [{ name: "Pat Writer" }],
            publishedAt: "2026-12-01T12:00:00.000Z",
          }),
          story(1, { authors: [{ name: "Sam Byline" }] }),
          story(2, { publishedAt: "2026-12-01T12:00:00.000Z" }),
        ],
        totalPosts: 3,
      },
    });
    mockHub.mockResolvedValueOnce({
      sports: [
        ...hub.sports,
        {
          sport: "lacrosse",
          cycleYear: 2027,
          counts: {
            all: 1,
            announced: 0,
            entered: 1,
            committed: 0,
            withdrawn: 0,
          },
          latest: [
            {
              sport: "lacrosse",
              wire,
              row: wireRow({ eventId: 20, position: "A" }),
            },
            {
              sport: "lacrosse",
              wire,
              row: wireRow({
                eventId: 21,
                firstName: "Wes",
                lastName: "Back",
                status: "withdrawn",
              }),
            },
          ],
        },
      ],
      moves: [
        {
          sport: "football",
          wire,
          row: wireRow({
            eventId: 30,
            firstName: "Max",
            lastName: "Size",
            position: "OT",
            heightIn: 78,
            weightLb: 310,
            classAtEntry: "RS-JR",
          }),
        },
      ],
    });
    const user = userEvent.setup();
    render(await content());
    expect(screen.getByText("The lead.")).toBeInTheDocument();
    expect(screen.getByText("Sam Byline")).toBeInTheDocument();
    const wireRegion = screen.getByRole("region", { name: "Portal wire" });
    expect(wireRegion).toHaveTextContent("OT6'6\" / 310R-Jr");

    const trackers = screen.getByRole("region", { name: /Trackers/ });
    // A sport without a short tab name uses its own.
    await user.click(within(trackers).getByRole("tab", { name: "lacrosse" }));
    const lacrosse = within(trackers).getByRole("tabpanel");
    expect(lacrosse).toHaveTextContent("A");
    expect(
      within(lacrosse).getByText(", returning to Montana"),
    ).toBeInTheDocument();
    await user.click(within(trackers).getByRole("tab", { name: "Men's BB" }));
    const empty = within(trackers).getByRole("tabpanel");
    expect(empty).toHaveTextContent("Nothing yet.");
    expect(empty).not.toHaveTextContent("announced");
  });

  it("leads with the wire before any portal story is published", async () => {
    mockFetch.mockResolvedValueOnce({ data: { posts: [], totalPosts: 0 } });
    render(await content());
    const wireRegion = screen.getByRole("region", { name: "Portal wire" });
    expect(within(wireRegion).getAllByRole("listitem").length).toBeGreaterThan(
      4,
    );
    expect(
      screen.getByRole("region", { name: /Trackers/ }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("river")).toBeNull();
  });

  it("features one story alone when that's all there is", async () => {
    mockFetch.mockResolvedValueOnce(stories(1));
    render(await content());
    const featured = screen.getByRole("region", { name: "Featured stories" });
    expect(within(featured).getAllByRole("article")).toHaveLength(1);
  });

  it("renders the skeleton", () => {
    const { container } = render(<PortalHubSkeleton />);
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
  });
});
