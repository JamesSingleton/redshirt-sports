import { render, screen, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import {
  playerData,
  playerDoc,
  playerSport,
  recruitment,
} from "../helpers/portal-player";

const { mockPublic, mockPlayer, mockGetPageMetadata } = vi.hoisted(() => ({
  mockPublic: vi.fn(),
  mockPlayer: vi.fn(),
  mockGetPageMetadata: vi.fn((input: unknown) => input),
}));

vi.mock("@/lib/portal-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/portal-data")>()),
  portalIsPublic: mockPublic,
  getCachedPortalPlayer: mockPlayer,
}));
vi.mock("@/lib/global-seo-settings", () => ({
  getPageMetadata: mockGetPageMetadata,
}));
vi.mock("@/lib/sanity-fetch", () => ({ sanityFetchPage: vi.fn() }));
vi.mock("@redshirt-sports/sanity/queries", () => ({
  queryPlayerStories: "PLAYER_STORIES",
}));
vi.mock("@/components/live-ad-slot", () => ({ LiveAdSlot: () => null }));
vi.mock("@/actions/submit-player-film", () => ({
  submitPlayerFilm: vi.fn(),
}));
vi.mock("@/components/json-ld", () => ({ JsonLdScript: () => null }));
vi.mock("@/lib/get-base-url", () => ({
  getBaseUrl: () => "https://redshirtsports.com/",
}));
vi.mock("@/components/sanity-image", () => ({
  __esModule: true,
  default: () => <img alt="" />,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  permanentRedirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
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

import FilmPage, {
  generateMetadata as filmMetadata,
} from "@/app/players/[slugId]/film/page";
import SchoolsPage, {
  generateMetadata as schoolsMetadata,
} from "@/app/players/[slugId]/schools/page";
import VisitsPage, {
  generateMetadata as visitsMetadata,
} from "@/app/players/[slugId]/visits/page";

const params = (slugId: string) => ({ params: Promise.resolve({ slugId }) });

/** The async content a page wraps in Suspense, rendered to an element. */
async function content(
  Page: typeof SchoolsPage,
  slugId = "jalen-brooks-100000",
) {
  const suspense = Page(params(slugId)) as ReactElement<{
    children: ReactElement;
  }>;
  const child = suspense.props.children as ReactElement<object>;
  const Component = child.type as (props: object) => Promise<ReactElement>;
  return Component(child.props);
}

const at = (day: number) =>
  `2026-01-${String(day).padStart(2, "0")}T17:00:00.000Z`;

/** Two cycles: this year's with visits of every kind, and an older one. */
const richDoc = () =>
  playerDoc({
    sports: [
      playerSport({
        recruitments: [
          recruitment({
            id: 2,
            status: "entered",
            destination: undefined,
            events: [
              { id: 1, type: "entered", occurredAt: at(2), superseded: false },
            ],
            offers: [
              {
                eventId: 10,
                occurredAt: at(3),
                schoolName: "Idaho",
                recruiterName: "Pat Lane",
              },
            ],
            interest: [
              {
                eventId: 11,
                type: "visited",
                occurredAt: at(4),
                schoolName: "Idaho",
                visitType: "official",
              },
              {
                eventId: 12,
                type: "visited",
                occurredAt: at(5),
                schoolName: "Idaho",
                visitType: "unofficial",
              },
              {
                eventId: 13,
                type: "coach_visit",
                occurredAt: at(6),
                schoolName: "Weber State",
                recruiterName: "Sam Ortiz",
              },
              {
                eventId: 14,
                type: "visit_scheduled",
                occurredAt: at(20),
                schoolName: "UC Davis",
              },
              {
                eventId: 15,
                type: "contacted",
                occurredAt: at(7),
                schoolName: "Montana State",
              },
            ],
          }),
          recruitment({ id: 1, cycleYear: 2024, status: "enrolled" }),
        ],
      }),
    ],
  });

const player = (doc = richDoc()) => ({
  kind: "player",
  data: playerData({ doc }),
});

describe("player schools and visits pages", () => {
  beforeEach(() => {
    mockPublic.mockReturnValue(true);
    mockPlayer.mockResolvedValue(player());
  });
  afterEach(() => vi.clearAllMocks());

  it("lists every school by cycle, details in full, with a way back", async () => {
    render(await content(SchoolsPage));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Schools & offers",
    );
    for (const link of screen.getAllByRole("link", { name: /Jalen Brooks/ })) {
      expect(link).toHaveAttribute("href", "/players/jalen-brooks-100000");
    }
    expect(
      screen.getByRole("heading", { name: "2026 cycle" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "2024 cycle" }),
    ).toBeInTheDocument();
    const [current] = screen.getAllByRole("table");
    const idaho = within(current!).getAllByRole("rowheader")[0]!;
    expect(idaho).toHaveTextContent("Recruited by Pat Lane");
    expect(idaho).toHaveTextContent("Offered Jan 3 · Official visit Jan 4");
    // In full here: nothing is cut to one line.
    expect(idaho.querySelector(".sm\\:truncate")).toBeNull();
    // The facts row comes along.
    expect(document.querySelector("dl")).toHaveTextContent("QB");
  });

  it("points from schools to visits with a summary card", async () => {
    render(await content(SchoolsPage));
    const card = screen.getByRole("link", { name: /Every visit/ });
    expect(card).toHaveAttribute("href", "/players/jalen-brooks-100000/visits");
    expect(card).toHaveTextContent("4 visits · 1 official · 1 coach visit");
  });

  it("says one visit, and several coach visits, in their own numbers", async () => {
    const visitsDoc = (interest: object[]) =>
      player(
        playerDoc({
          sports: [
            playerSport({ recruitments: [recruitment({ interest } as never)] }),
          ],
        }),
      );
    mockPlayer.mockResolvedValue(
      visitsDoc([
        {
          eventId: 41,
          type: "visited",
          occurredAt: at(4),
          schoolName: "Idaho",
        },
      ]),
    );
    const one = render(await content(SchoolsPage));
    expect(screen.getByRole("link", { name: /Every visit/ })).toHaveTextContent(
      /^Visits1 visitEvery visit$/,
    );
    one.unmount();

    mockPlayer.mockResolvedValue(
      visitsDoc([
        {
          eventId: 42,
          type: "coach_visit",
          occurredAt: at(4),
          schoolName: "Idaho",
          recruiterName: "Pat Lane",
        },
        {
          eventId: 43,
          type: "coach_visit",
          occurredAt: at(5),
          schoolName: "Idaho",
          recruiterName: "Sam Ortiz",
        },
      ]),
    );
    render(await content(SchoolsPage));
    expect(screen.getByRole("link", { name: /Every visit/ })).toHaveTextContent(
      "2 visits · 2 coach visits",
    );
  });

  it("has no visits card without visits", async () => {
    mockPlayer.mockResolvedValue(player(playerDoc()));
    render(await content(SchoolsPage));
    expect(screen.queryByRole("link", { name: /Every visit/ })).toBeNull();
  });

  it("titles one cycle plainly", async () => {
    mockPlayer.mockResolvedValue(player(playerDoc()));
    render(await content(SchoolsPage));
    expect(
      screen.getByRole("heading", { name: "Every school" }),
    ).toBeInTheDocument();
  });

  it("counts visits, ranks schools by them, and lists every visit", async () => {
    render(await content(VisitsPage));
    const tiles = document.querySelector("dl")!;
    // The visits page's tiles come after the facts row.
    const stats = document.querySelectorAll("dl")[1]!;
    expect(tiles).toHaveTextContent("QB");
    expect(stats).toHaveTextContent("Visits4");
    expect(stats).toHaveTextContent("Official1");
    expect(stats).toHaveTextContent("Unofficial1");
    expect(stats).toHaveTextContent("Coach visits1");

    const ranked = within(screen.getByRole("list")).getAllByRole("link");
    expect(ranked[0]).toHaveTextContent("Idaho");
    expect(ranked[0]).toHaveTextContent("1 official · 1 unofficial");
    expect(ranked[0]).toHaveTextContent(/2$/);
    // A planned visit with no type reported.
    expect(ranked[1]).toHaveTextContent("UC Davis1 visit");
    expect(ranked[2]).toHaveTextContent("1 coach");
    // Contact isn't a visit.
    expect(screen.queryByText("Montana State")).toBeNull();

    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/UC Davis.*Visit.*Jan 20, 2026Scheduled/),
      expect.stringMatching(/Weber State.*Coach visitSam Ortiz/),
      expect.stringMatching(/Idaho.*Unofficial visit/),
      expect.stringMatching(/Idaho.*Official visit/),
    ]);
    // A school's list entry jumps to its newest visit.
    const target = ranked[0]!.getAttribute("href")!.slice(1);
    expect(rows[2]).toHaveAttribute("id", target);
    expect(rows[3]).not.toHaveAttribute("id");
    expect(screen.getByText("Newest first · 1 scheduled")).toBeInTheDocument();
  });

  it("counts several plain visits in the plural and leaves undisclosed schools apart", async () => {
    mockPlayer.mockResolvedValue(
      player(
        playerDoc({
          sports: [
            playerSport({
              recruitments: [
                recruitment({
                  interest: [
                    {
                      eventId: 21,
                      type: "visited",
                      occurredAt: at(4),
                      schoolName: "Idaho",
                    },
                    {
                      eventId: 22,
                      type: "visited",
                      occurredAt: at(5),
                      schoolName: "Idaho",
                    },
                    { eventId: 23, type: "visited", occurredAt: at(6) },
                  ],
                }),
              ],
            }),
          ],
        }),
      ),
    );
    render(await content(VisitsPage));
    const ranked = within(screen.getByRole("list")).getAllByRole("link");
    expect(ranked[0]).toHaveTextContent("Idaho2 visits");
    expect(ranked[1]).toHaveTextContent("Undisclosed1 visit");
    expect(screen.getByText("2 schools")).toBeInTheDocument();
  });

  it("says one school in the singular", async () => {
    mockPlayer.mockResolvedValue(
      player(
        playerDoc({
          sports: [
            playerSport({
              recruitments: [
                recruitment({
                  interest: [
                    {
                      eventId: 31,
                      type: "visited",
                      occurredAt: at(4),
                      schoolName: "Idaho",
                    },
                  ],
                }),
              ],
            }),
          ],
        }),
      ),
    );
    render(await content(VisitsPage));
    expect(screen.getByText("1 school")).toBeInTheDocument();
    expect(screen.getByText("Newest first")).toBeInTheDocument();
  });

  it("404s while hidden, for an unknown id, and when there's nothing to list", async () => {
    mockPublic.mockReturnValue(false);
    expect(() => SchoolsPage(params("jalen-brooks-100000"))).toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(() => VisitsPage(params("jalen-brooks-100000"))).toThrow(
      "NEXT_NOT_FOUND",
    );
    mockPublic.mockReturnValue(true);

    mockPlayer.mockResolvedValueOnce(null);
    await expect(content(SchoolsPage)).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(content(SchoolsPage, "not-an-id")).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );

    // Offers but no visits: a schools page, no visits page.
    mockPlayer.mockResolvedValue(player(playerDoc()));
    await expect(content(VisitsPage)).rejects.toThrow("NEXT_NOT_FOUND");
    // No sport at all.
    mockPlayer.mockResolvedValue(player(playerDoc({ sports: [] })));
    await expect(content(SchoolsPage)).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("moves stale slugs and merged players, keeping the page", async () => {
    await expect(content(VisitsPage, "old-name-100000")).rejects.toThrow(
      "REDIRECT /players/jalen-brooks-100000/visits",
    );
    mockPlayer.mockResolvedValueOnce({
      kind: "redirect",
      id: 100009,
      slug: "jay-brooks",
    });
    await expect(content(SchoolsPage)).rejects.toThrow(
      "REDIRECT /players/jay-brooks-100009/schools",
    );
  });

  it("titles each page, and keeps empty or unindexed ones out of search", async () => {
    expect(await schoolsMetadata(params("jalen-brooks-100000"))).toMatchObject({
      title: "Jalen Brooks Schools & Offers",
      slug: "/players/jalen-brooks-100000/schools",
      noIndex: false,
    });
    expect(await visitsMetadata(params("jalen-brooks-100000"))).toMatchObject({
      title: "Jalen Brooks Visits",
      slug: "/players/jalen-brooks-100000/visits",
      description: expect.stringContaining("official, unofficial, and coach"),
    });

    mockPlayer.mockResolvedValue({
      kind: "player",
      data: playerData({ doc: playerDoc(), indexable: false }),
    });
    expect(
      (await schoolsMetadata(params("jalen-brooks-100000"))) as {
        noIndex: boolean;
      },
    ).toMatchObject({ noIndex: true });
    mockPlayer.mockResolvedValue(player(playerDoc()));
    expect(await visitsMetadata(params("jalen-brooks-100000"))).toMatchObject({
      noIndex: true,
    });

    mockPlayer.mockResolvedValue(null);
    expect(await schoolsMetadata(params("jalen-brooks-100000"))).toEqual({});
    mockPublic.mockReturnValue(false);
    expect(await visitsMetadata(params("jalen-brooks-100000"))).toEqual({});
  });

  it("asks for film of the player, sending only their id", async () => {
    const { container } = render(await content(FilmPage as typeof SchoolsPage));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Suggest film of Jalen Brooks",
    );
    expect(
      container.querySelector('input[type="hidden"][name="playerId"]'),
    ).toHaveAttribute("value", "100000");
    expect(screen.getByLabelText(/^Link/)).toHaveAttribute("type", "url");
    expect(screen.getByRole("link", { name: "Jalen Brooks" })).toHaveAttribute(
      "href",
      "/players/jalen-brooks-100000",
    );
  });

  it("checks the film form's address like the profile, and keeps it out of search", async () => {
    mockPublic.mockReturnValue(false);
    expect(() => FilmPage(params("jalen-brooks-100000"))).toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(await filmMetadata(params("jalen-brooks-100000"))).toEqual({});
    mockPublic.mockReturnValue(true);

    const film = FilmPage as typeof SchoolsPage;
    await expect(content(film, "old-name-100000")).rejects.toThrow(
      "REDIRECT /players/jalen-brooks-100000/film",
    );
    mockPlayer.mockResolvedValueOnce({
      kind: "redirect",
      id: 100009,
      slug: "jay-brooks",
    });
    await expect(content(film)).rejects.toThrow(
      "REDIRECT /players/jay-brooks-100009/film",
    );
    mockPlayer.mockResolvedValueOnce(null);
    await expect(content(film)).rejects.toThrow("NEXT_NOT_FOUND");

    expect(await filmMetadata(params("jalen-brooks-100000"))).toMatchObject({
      title: "Suggest Film of Jalen Brooks",
      slug: "/players/jalen-brooks-100000/film",
      noIndex: true,
    });
    mockPlayer.mockResolvedValueOnce(null);
    expect(await filmMetadata(params("jalen-brooks-100000"))).toEqual({});
  });
});
