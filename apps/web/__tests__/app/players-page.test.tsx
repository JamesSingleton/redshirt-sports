import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import {
  playerData,
  playerDoc,
  playerSport,
  recruitment,
} from "../helpers/portal-player";
import { wireData, wireRow } from "../helpers/portal-wire";

const {
  mockPublic,
  mockPlayer,
  mockCycles,
  mockWire,
  mockStories,
  mockGetPageMetadata,
  mockRecruiting,
} = vi.hoisted(() => ({
  mockRecruiting: vi.fn(),
  mockStories: vi.fn(),
  mockPublic: vi.fn(),
  mockPlayer: vi.fn(),
  mockCycles: vi.fn(),
  mockWire: vi.fn(),
  mockGetPageMetadata: vi.fn((input: unknown) => input),
}));

vi.mock("@/lib/get-base-url", () => ({
  getBaseUrl: () => "https://redshirtsports.com/",
}));
vi.mock("@/lib/portal-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/portal-data")>()),
  portalIsPublic: mockPublic,
  recruitingIsPublic: mockRecruiting,
  getCachedPortalPlayer: mockPlayer,
  getCachedPortalCycles: mockCycles,
  getCachedPortalWire: mockWire,
}));
vi.mock("@/components/live-ad-slot", () => ({
  LiveAdSlot: ({
    placement,
    sportSlugs = [],
  }: {
    placement: string;
    sportSlugs?: string[];
  }) => (
    <div
      data-testid="live-ad-slot"
      data-placement={placement}
      data-sports={sportSlugs.join(",")}
    />
  ),
}));
vi.mock("@/lib/sanity-fetch", () => ({ sanityFetchPage: mockStories }));
vi.mock("@redshirt-sports/sanity/queries", () => ({
  queryPlayerStories: "PLAYER_STORIES",
}));
vi.mock("@/components/sanity-image", () => ({
  __esModule: true,
  default: ({ alt }: { alt?: string }) => (
    <img alt={alt ?? ""} aria-hidden={alt === "" ? "true" : undefined} />
  ),
}));
vi.mock("@/lib/global-seo-settings", () => ({
  getPageMetadata: mockGetPageMetadata,
}));
vi.mock("@/components/json-ld", () => ({
  JsonLdScript: ({ data, id }: { data: unknown; id: string }) => (
    <script type="application/ld+json" id={id}>
      {JSON.stringify(data)}
    </script>
  ),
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

import PlayerPage, { generateMetadata } from "@/app/players/[slugId]/page";
import { PlayerProfileSkeleton } from "@/components/portal/player-profile";

const params = (slugId: string) => ({ params: Promise.resolve({ slugId }) });

/** The async content the page wraps in Suspense, rendered to an element. */
async function content(slugId: string) {
  const suspense = PlayerPage(params(slugId)) as ReactElement<{
    children: ReactElement;
  }>;
  const child = suspense.props.children as ReactElement<object>;
  const Component = child.type as (props: object) => Promise<ReactElement>;
  return Component(child.props);
}

const player = (data = playerData()) => ({ kind: "player", data });

/** A career long enough to fold: next school, four colleges, high school. */
const longCareer = () =>
  playerDoc({
    hsGradYear: 2019,
    sports: [
      playerSport({
        enrollments: [
          { schoolName: "Alpha College", startYear: 2019, endYear: 2019 },
          { schoolName: "Beta College", startYear: 2020, endYear: 2021 },
          { schoolName: "Gamma College", startYear: 2022, endYear: 2023 },
          { schoolId: "montana", startYear: 2024 },
        ],
      }),
    ],
  });

describe("player profile page", () => {
  beforeEach(() => {
    mockPublic.mockReturnValue(true);
    mockStories.mockResolvedValue({ data: [] });
    mockPlayer.mockResolvedValue(player());
    mockCycles.mockResolvedValue({ cycles: [2026, 2025], current: 2026 });
    mockWire.mockResolvedValue(
      wireData([
        wireRow({
          eventId: 1,
          firstName: "Ann",
          lastName: "Lee",
          position: "WR",
        }),
        wireRow({
          eventId: 2,
          firstName: "Bo",
          lastName: "Cole",
          position: "QB",
        }),
      ]),
    );
  });
  afterEach(() => vi.clearAllMocks());

  it("is a real 404 while the portal is hidden", async () => {
    mockPublic.mockReturnValue(false);
    expect(() => PlayerPage(params("jalen-brooks-100000"))).toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(await generateMetadata(params("jalen-brooks-100000"))).toEqual({});
    expect(mockPlayer).not.toHaveBeenCalled();
  });

  it("404s a malformed or unknown id, looking up only the well-formed one", async () => {
    await expect(content("jalen-brooks")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockPlayer).not.toHaveBeenCalled();
    mockPlayer.mockResolvedValueOnce(null);
    await expect(content("jalen-brooks-999999")).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(await generateMetadata(params("nope"))).toEqual({});
  });

  it("sends merged ids and stale slugs to the one address", async () => {
    const merged = { kind: "redirect", id: 100001, slug: "jalen-brooks" };
    mockPlayer.mockResolvedValueOnce(merged);
    await expect(content("jalen-brooks-100000")).rejects.toThrow(
      "REDIRECT /players/jalen-brooks-100001",
    );
    await expect(content("j-brooks-100000")).rejects.toThrow(
      "REDIRECT /players/jalen-brooks-100000",
    );
    mockPlayer.mockResolvedValueOnce(merged);
    expect(await generateMetadata(params("jalen-brooks-100000"))).toEqual({});
  });

  it("titles and canonicalizes the page; noindex until they commit", async () => {
    expect(await generateMetadata(params("jalen-brooks-100000"))).toEqual({
      title: "Jalen Brooks College Football Transfer Portal Profile",
      description: expect.stringContaining("committed to Boise State"),
      slug: "/players/jalen-brooks-100000",
      noIndex: false,
    });
    mockPlayer.mockResolvedValueOnce(player(playerData({ indexable: false })));
    expect(await generateMetadata(params("jalen-brooks-100000"))).toMatchObject(
      { noIndex: true },
    );
  });

  it("shows the header: name, position, facts, and the move", async () => {
    const { container } = render(await content("jalen-brooks-100000"));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Jalen Brooks",
    );
    // No kicker over the name: the breadcrumb and move card already say it.
    expect(screen.queryByText(/Transfer Portal ·/)).toBeNull();
    // The facts row: short values, spelled out on hover and for screen readers.
    const facts = container.querySelector("dl")!;
    expect(facts).toHaveTextContent("Position");
    expect(within(facts).getByTitle("Quarterback")).toHaveTextContent("QB");
    expect(within(facts).getByTitle("Redshirt Junior")).toHaveTextContent(
      "R-Jr",
    );
    expect(within(facts).getByText(`6'3" / 215`)).toBeInTheDocument();
    // No number on file: the cell is left out, not shown as a dash.
    expect(within(facts).queryByText("Number")).toBeNull();
    expect(facts).not.toHaveTextContent("—");
    // High school and hometown, as on the tracker row.
    expect(screen.getByText("Sentinel (Missoula, MT)")).toBeInTheDocument();
    // Only the journey's last stop now: the facts card is gone.
    expect(screen.getAllByText("Sentinel")).toHaveLength(1);
    expect(screen.getByText("New school")).toBeInTheDocument();
    expect(screen.getByText("Committed Jan 5, 2026")).toBeInTheDocument();
    // What the old status card said, now on the move card.
    expect(
      screen.getByText("Entered Jan 2, 2026 · Undergraduate transfer"),
    ).toBeInTheDocument();
    // The breadcrumb marks where you are.
    expect(
      screen.getByText("Jalen Brooks", { selector: "[aria-current]" }),
    ).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
    // One page: no tabs.
    expect(screen.queryByRole("navigation", { name: "Profile" })).toBeNull();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(crumbs).getByRole("link", { name: "Transfer Portal" }),
    ).toHaveAttribute("href", "/college/football/transfer-portal");

    const ld = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!
        .textContent!,
    );
    expect(ld["@type"]).toBe("ProfilePage");
    expect(mockWire).toHaveBeenCalledWith("football", 2026, "transfer");
  });

  it("shows journey, offers, and the sidebar, without repeating the move card", async () => {
    const { container } = render(await content("jalen-brooks-100000"));
    expect(screen.queryByRole("heading", { name: "Portal status" })).toBeNull();
    expect(screen.queryByText("Eligibility")).toBeNull();
    expect(screen.queryByText("Days in portal")).toBeNull();
    // No level or conference anywhere.
    expect(screen.queryByText("FCS")).toBeNull();
    expect(screen.queryByText(/Big Sky/)).toBeNull();

    expect(screen.getByText("3 stops · newest first")).toBeInTheDocument();
    expect(screen.getByText("Next school")).toBeInTheDocument();
    expect(screen.getByText("Entered portal")).toBeInTheDocument();
    expect(screen.getByText("Missoula, MT · high school")).toBeInTheDocument();

    expect(screen.getByText("1 school reported")).toBeInTheDocument();
    expect(screen.queryByText("Conference")).toBeNull();
    // One table row per school; nothing folded away.
    expect(
      screen.getByRole("heading", { name: "Schools" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Details")).toBeNull();
    expect(container.querySelector("caption")).toHaveTextContent(
      "Schools reported to have offered, contacted, or hosted the player",
    );

    expect(
      screen.getByRole("heading", { name: "Montana portal moves" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "More quarterbacks in the portal" }),
    ).toBeInTheDocument();
    // In both lists: he left Montana and plays QB. The initials aren't read out.
    expect(screen.getAllByRole("link", { name: /Bo Cole/ })).toHaveLength(2);
    expect(
      screen
        .getAllByRole("link", { name: /Bo Cole/ })[0]!
        .querySelector("[aria-hidden]"),
    ).toHaveTextContent("BC");
    expect(screen.getAllByRole("link", { name: /Bo Cole/ })[0]).toHaveAttribute(
      "href",
      "/players/jalen-brooks-100002",
    );
  });

  it("folds two empty lists into one card", async () => {
    mockWire.mockResolvedValue(wireData([]));
    render(await content("jalen-brooks-100000"));
    expect(
      screen.getByRole("heading", { name: "Around the portal" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Montana portal moves" }),
    ).toBeNull();
    expect(
      screen.getByRole("link", { name: /Montana in the tracker/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Full portal tracker/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No other Montana players in the 2026 portal yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No other quarterbacks in the 2026 portal yet."),
    ).toBeInTheDocument();
  });

  it("folds a long journey behind Show all", async () => {
    mockPlayer.mockResolvedValueOnce(player(playerData({ doc: longCareer() })));
    render(await content("jalen-brooks-100000"));
    expect(screen.getByText("6 stops · newest first")).toBeInTheDocument();
    expect(screen.queryByText("Alpha College")).toBeNull();
    const more = screen.getByRole("button", { name: /Show all 6 stops/ });
    expect(more).toHaveTextContent("Earlier: Alpha College, Sentinel");
    fireEvent.click(more);
    // Focus lands where the new stops start, not at the top of the page.
    expect(document.activeElement).toHaveTextContent("Showing all 6 stops");
    expect(screen.getByText("Alpha College")).toBeInTheDocument();
    expect(screen.getByText("Class of 2019")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("shows one stop past the fold rather than folding it alone", async () => {
    const doc = longCareer();
    doc.highSchoolName = undefined;
    mockPlayer.mockResolvedValueOnce(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));
    expect(screen.getByText("5 stops · newest first")).toBeInTheDocument();
    expect(screen.getByText("Alpha College")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("shows withdrawals, grad transfers, and every offer", async () => {
    const doc = playerDoc({
      sports: [
        playerSport({
          recruitments: [
            recruitment({
              id: 2,
              status: "withdrawn",
              isGradTransfer: true,
              classAtEntry: undefined,
              offers: [
                {
                  eventId: 30,
                  occurredAt: "2026-01-03T17:00:00.000Z",
                  schoolName: "Carroll College",
                },
                {
                  eventId: 31,
                  occurredAt: "2026-01-03T17:00:00.000Z",
                  schoolName: "Rocky Mountain",
                },
                {
                  eventId: 32,
                  occurredAt: "2026-01-03T17:00:00.000Z",
                  schoolName: "Montana Tech",
                },
                { eventId: 33, occurredAt: "2026-01-03T17:00:00.000Z" },
              ],
            }),
            recruitment({ id: 1, cycleYear: 2024, status: "enrolled" }),
          ],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));
    expect(
      screen.getByRole("img", {
        name: "Grad transfer: earned a degree before transferring",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Returning to Montana")).toBeInTheDocument();
    expect(
      screen.getByText("Entered Jan 2, 2026 · Graduate transfer"),
    ).toBeInTheDocument();
    expect(screen.getByText("5 schools reported")).toBeInTheDocument();
    // An offer with no school, and one from an earlier cycle.
    expect(screen.getByText("Undisclosed")).toBeInTheDocument();
    expect(screen.getByText("2024 cycle")).toBeInTheDocument();
  });

  it("handles a player with little on record", async () => {
    mockWire.mockResolvedValue(wireData([]));
    mockPlayer.mockResolvedValueOnce(
      player(
        playerData({
          doc: playerDoc({
            highSchoolName: undefined,
            hometownCity: undefined,
            hometownState: undefined,
            sports: [
              playerSport({
                position: undefined,
                heightIn: undefined,
                weightLb: undefined,
                enrollments: [],
                recruitments: [
                  recruitment({
                    status: "entered",
                    classAtEntry: undefined,
                    destination: undefined,
                    offers: [],
                  }),
                ],
              }),
            ],
          }),
        }),
      ),
    );
    render(await content("jalen-brooks-100000"));
    expect(screen.getAllByText("Undecided").length).toBeGreaterThan(0);
    expect(screen.getByText("Next school")).toBeInTheDocument();
    expect(screen.queryByText(/Quarterback/)).toBeNull();
    expect(screen.queryByText("Offers & reported interest")).toBeNull();

    // No sports at all: just the name.
    mockPlayer.mockResolvedValueOnce(
      player(
        playerData({
          doc: playerDoc({
            highSchoolName: undefined,
            hometownCity: undefined,
            hometownState: undefined,
            sports: [],
          }),
        }),
      ),
    );
    render(await content("jalen-brooks-100000"));
    expect(
      screen.getByText("No portal moves on record yet."),
    ).toBeInTheDocument();

    // A sport we don't track: no cycles, no wire, no sidebar.
    mockPlayer.mockResolvedValueOnce(
      player(
        playerData({
          doc: playerDoc({
            sports: [
              playerSport({
                sportSlug: "lacrosse",
                position: "ZZ",
                recruitments: [],
              }),
            ],
          }),
        }),
      ),
    );
    const lax = render(await content("jalen-brooks-100000"));
    expect(lax.container.querySelector("aside h2")).toBeNull();
    expect(mockCycles).not.toHaveBeenCalledWith("lacrosse");
  });

  it("copes with unknown schools and positions, dropped moves, and an empty journey", async () => {
    // An unknown origin, an odd position code, a class, a dropped commitment.
    mockPlayer.mockResolvedValueOnce(
      player(
        playerData({
          doc: playerDoc({
            sports: [
              playerSport({
                position: "ZZ",
                enrollments: [{ schoolId: "montana", startYear: 2024 }],
                recruitments: [
                  recruitment({
                    origin: { schoolId: "montana" },
                    events: [
                      {
                        id: 1,
                        type: "entered",
                        occurredAt: "2026-01-02T17:00:00.000Z",
                        superseded: false,
                      },
                      {
                        id: 2,
                        type: "committed",
                        occurredAt: "2026-01-03T17:00:00.000Z",
                        schoolName: "Idaho",
                        superseded: true,
                      },
                    ],
                  }),
                ],
              }),
            ],
          }),
        }),
      ),
    );
    const odd = render(await content("jalen-brooks-100000"));
    // A code we can't spell out shows as the code.
    expect(odd.container.querySelector("dl")).toHaveTextContent("ZZ");
    expect(within(odd.container).queryByTitle("ZZ")).toBeNull();
    expect(screen.getByText("Committed to Idaho")).toHaveClass("line-through");
    // Said in words too: strikethrough isn't announced.
    expect(screen.getByText("Dropped")).toBeInTheDocument();
    odd.unmount();

    // Nothing known about where they came from, and no position.
    mockPlayer.mockResolvedValueOnce(
      player(
        playerData({
          doc: playerDoc({
            sports: [
              playerSport({
                position: undefined,
                recruitments: [recruitment({ origin: {} })],
              }),
            ],
          }),
        }),
      ),
    );
    const unknown = render(await content("jalen-brooks-100000"));
    expect(
      within(unknown.container).getByText("Undisclosed"),
    ).toBeInTheDocument();
    expect(
      within(unknown.container).getByTitle("Redshirt Junior"),
    ).toBeInTheDocument();
    expect(unknown.container.querySelector("dl")).not.toHaveTextContent(
      "Position",
    );
    unknown.unmount();

    // Enrolled with no schools on record: no journey stops at all.
    mockPlayer.mockResolvedValueOnce(
      player(
        playerData({
          doc: playerDoc({
            highSchoolName: undefined,
            sports: [
              playerSport({
                enrollments: [],
                recruitments: [recruitment({ status: "enrolled" })],
              }),
            ],
          }),
        }),
      ),
    );
    const enrolled = render(await content("jalen-brooks-100000"));
    expect(screen.getByText("Enrolled Jan 5, 2026")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Journey" })).toBeNull();
    enrolled.unmount();

    // The tracker has no wire for the cycle: no sidebar lists.
    mockWire.mockResolvedValueOnce(null);
    const nowire = render(await content("jalen-brooks-100000"));
    expect(nowire.container.querySelector("aside h2")).toBeNull();
  });

  it("badges the headshot with the logo of the school they're headed to", async () => {
    const data = playerData();
    const logo = {
      asset: { _ref: "image-abc-200x200-svg", _type: "reference" },
    };
    data.schools = {
      ...data.schools,
      boise: { ...data.schools.boise!, image: logo },
    };
    mockPlayer.mockResolvedValueOnce(player(data));
    render(await content("jalen-brooks-100000"));
    // The committed school, named beside the hometown and badged on the photo.
    const band = screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(band).toHaveTextContent("Boise State University");
    expect(
      band.parentElement!.querySelector('[title="Boise State University"]'),
    ).not.toBeNull();
  });

  it("lists visits and contact with the offers", async () => {
    const doc = playerDoc({
      sports: [
        playerSport({
          recruitments: [
            recruitment({
              events: [
                {
                  id: 1,
                  type: "entered",
                  occurredAt: "2026-01-02T17:00:00.000Z",
                  superseded: false,
                },
                {
                  id: 2,
                  type: "committed",
                  occurredAt: "2026-01-05T17:00:00.000Z",
                  schoolId: "boise",
                  superseded: false,
                },
              ],
              interest: [
                {
                  eventId: 5,
                  type: "visited",
                  occurredAt: "2026-01-04T17:00:00.000Z",
                  schoolName: "Idaho",
                },
                {
                  eventId: 6,
                  type: "visit_scheduled",
                  occurredAt: "2026-01-08T17:00:00.000Z",
                  schoolName: "Weber State",
                },
                {
                  eventId: 7,
                  type: "visit_scheduled",
                  occurredAt: "2026-01-09T17:00:00.000Z",
                  schoolName: "UC Davis",
                },
                {
                  eventId: 8,
                  type: "contacted",
                  occurredAt: "2026-01-03T17:00:00.000Z",
                },
              ],
            }),
          ],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));

    expect(
      screen.getByRole("heading", { name: "Schools" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("5 schools reported · 1 visited · 2 visits scheduled"),
    ).toBeInTheDocument();
    // Committed first, then visited, a visit on the calendar, then contact.
    const table = screen.getByRole("table");
    const schools = within(table)
      .getAllByRole("rowheader")
      .map((cell) => cell.textContent);
    expect(schools[0]).toMatch(/Boise State University/);
    expect(schools[1]).toMatch(/Idaho/);
    // The committed row is marked, not just its pill.
    expect(within(table).getAllByRole("row")[1]!.className).toContain(
      "bg-primary/5",
    );
    // The pill shows in its column on wider screens and under the name on
    // phones: two copies, one hidden by CSS at each width.
    expect(within(table).getAllByText("Visited")).toHaveLength(2);
    expect(within(table).getAllByText("Visit scheduled")).toHaveLength(4);
    expect(within(table).getAllByText("Reported contact")).toHaveLength(2);
    // The committed school's other facts are its detail.
    expect(within(table).getByText("Offered Jan 3")).toBeInTheDocument();

    // Moves don't link articles: those are the Stories section, from Studio tags.
    expect(screen.queryByRole("link", { name: /^Story/ })).toBeNull();
  });

  it("names who recruited them, most recent first, only when reported", async () => {
    const doc = playerDoc({
      sports: [
        playerSport({
          recruitments: [
            recruitment({
              status: "entered",
              offers: [
                {
                  eventId: 50,
                  occurredAt: "2026-01-03T17:00:00.000Z",
                  schoolName: "Idaho",
                  recruiterName: "Pat Lane",
                },
                {
                  eventId: 51,
                  occurredAt: "2026-01-03T17:00:00.000Z",
                  schoolName: "Weber State",
                },
              ],
              interest: [
                {
                  eventId: 52,
                  type: "visited",
                  occurredAt: "2026-01-06T17:00:00.000Z",
                  schoolName: "Idaho",
                  recruiterName: "Sam Ortiz",
                },
              ],
            }),
          ],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));
    const [idaho, weber] = within(screen.getByRole("table")).getAllByRole(
      "rowheader",
    );
    expect(idaho).toHaveTextContent("Recruited by Sam Ortiz");
    expect(idaho).not.toHaveTextContent("Pat Lane");
    // No recruiter reported: no line, and never a dash.
    expect(weber).not.toHaveTextContent("Recruited by");
    expect(weber).not.toHaveTextContent("—");
  });

  it("shows the top ten schools and links to every school and visit", async () => {
    const offers = Array.from({ length: 11 }, (_, index) => ({
      eventId: 60 + index,
      occurredAt: "2026-01-03T17:00:00.000Z",
      schoolName: `College ${index + 1}`,
    }));
    const doc = playerDoc({
      sports: [
        playerSport({
          recruitments: [
            recruitment({
              status: "entered",
              offers,
              interest: [
                {
                  eventId: 80,
                  type: "visited",
                  occurredAt: "2026-01-04T17:00:00.000Z",
                  schoolName: "College 1",
                  visitType: "official",
                },
                {
                  eventId: 81,
                  type: "visit_scheduled",
                  occurredAt: "2026-01-09T17:00:00.000Z",
                  schoolName: "College 2",
                  visitType: "unofficial",
                },
                {
                  eventId: 82,
                  type: "coach_visit",
                  occurredAt: "2026-01-06T17:00:00.000Z",
                  schoolName: "College 3",
                  recruiterName: "Pat Lane",
                },
              ],
            }),
          ],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("rowheader")).toHaveLength(10);
    expect(
      screen.getByRole("link", { name: /All 11 schools/ }),
    ).toHaveAttribute("href", "/players/jalen-brooks-100000/schools");
    expect(
      screen.getByRole("link", { name: /3 visits · 1 official/ }),
    ).toHaveAttribute("href", "/players/jalen-brooks-100000/visits");
    // Visit types read in the school's details, and a coach visit is a status.
    const [first, second] = within(table).getAllByRole("rowheader");
    expect(first).toHaveTextContent("Official visit");
    expect(first).toHaveTextContent("Offered Jan 3");
    expect(second).toHaveTextContent("Unofficial visit scheduled");
    expect(within(table).getAllByText("Coach visit")).toHaveLength(2);
  });

  it("links to one visit in the singular, without an official count", async () => {
    const doc = playerDoc({
      sports: [
        playerSport({
          recruitments: [
            recruitment({
              interest: [
                {
                  eventId: 90,
                  type: "visited",
                  occurredAt: "2026-01-04T17:00:00.000Z",
                  schoolName: "Idaho",
                },
              ],
            }),
          ],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));
    expect(screen.getByRole("link", { name: "1 visit" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /All \d+ schools/ })).toBeNull();
  });

  it("says one visit scheduled in the singular", async () => {
    const doc = playerDoc({
      sports: [
        playerSport({
          recruitments: [
            recruitment({
              status: "entered",
              offers: [],
              interest: [
                {
                  eventId: 6,
                  type: "visit_scheduled",
                  occurredAt: "2026-01-08T17:00:00.000Z",
                  schoolName: "Weber State",
                },
              ],
            }),
          ],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));
    expect(
      screen.getByText("1 school reported · 1 visit scheduled"),
    ).toBeInTheDocument();
  });

  it("shows the number and links out to film, four before Show all", async () => {
    const film = (id: number, postedOn?: string) => ({
      id,
      url: `https://www.hudl.com/video/3/${id}/abc`,
      site: "hudl" as const,
      title: `Highlights ${id}`,
      kind: "highlights" as const,
      ...(postedOn ? { postedOn } : {}),
    });
    const doc = playerDoc({
      sports: [
        playerSport({
          jerseyNumber: 7,
          film: [
            film(5, "2026-11-17"),
            film(4, "2026-10-01"),
            film(3),
            film(2),
            film(1),
          ],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    const { container } = render(await content("jalen-brooks-100000"));

    const facts = container.querySelector("dl")!;
    expect(within(facts).getByText("Number")).toBeInTheDocument();
    expect(within(facts).getByText("#7")).toBeInTheDocument();

    const section = screen
      .getByRole("heading", { name: "Film" })
      .closest("section")!;
    expect(section).toHaveTextContent("5 links · opens off-site");
    const first = within(section).getByRole("link", { name: /Highlights 5/ });
    expect(first).toHaveAttribute("href", "https://www.hudl.com/video/3/5/abc");
    expect(first).toHaveAttribute("target", "_blank");
    expect(first).toHaveAttribute("rel", "noopener noreferrer nofollow");
    // A calendar date, not shifted a day by the New York time zone.
    expect(first).toHaveTextContent("Hudl · Highlights · Nov 17, 2026");
    expect(first).toHaveTextContent("(opens Hudl)");
    expect(within(section).getByText("All 5 film links")).toBeInTheDocument();
    expect(
      within(section).getByRole("link", { name: /Suggest more film/ }),
    ).toHaveAttribute("href", "/players/jalen-brooks-100000/film");
    expect(screen.queryByText(/Have film of/)).toBeNull();
    // Nothing embedded.
    expect(container.querySelector("iframe")).toBeNull();
    // Schools come before film, film before the journey.
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings.indexOf("Schools")).toBeLessThan(headings.indexOf("Film"));
    expect(headings.indexOf("Film")).toBeLessThan(headings.indexOf("Journey"));
  });

  it("lists ten schools, linking to the rest; one film link, no fold", async () => {
    const offers = Array.from({ length: 11 }, (_, index) => ({
      eventId: 40 + index,
      occurredAt: "2026-01-03T17:00:00.000Z",
      schoolName: `College ${index + 1}`,
    }));
    const doc = playerDoc({
      sports: [
        playerSport({
          film: [
            {
              id: 1,
              url: "https://youtu.be/abc",
              site: "youtube",
              title: "Junior season",
              kind: "game",
            },
          ],
          recruitments: [recruitment({ status: "entered", offers })],
        }),
      ],
    });
    mockPlayer.mockResolvedValue(player(playerData({ doc })));
    render(await content("jalen-brooks-100000"));
    expect(
      within(screen.getByRole("table")).getAllByRole("rowheader"),
    ).toHaveLength(10);
    // Offers only: every school is a link away, and there's no visits link.
    expect(
      screen.getByRole("link", { name: /All 11 schools/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /visit/ })).toBeNull();
    const section = screen
      .getByRole("heading", { name: "Film" })
      .closest("section")!;
    expect(section).toHaveTextContent("1 link · opens off-site");
    // No posting date: just the site and kind.
    expect(
      within(section).getByRole("link", { name: /Junior season/ }),
    ).toHaveTextContent("YouTube · Full game");
    expect(within(section).queryByText(/film links/)).toBeNull();
  });

  it("has no Film section without film", async () => {
    render(await content("jalen-brooks-100000"));
    expect(screen.queryByRole("heading", { name: "Film" })).toBeNull();
    // One quiet line asks for some instead.
    expect(
      screen.getByRole("link", { name: "Suggest a link" }),
    ).toHaveAttribute("href", "/players/jalen-brooks-100000/film");
    expect(screen.getByText(/Have film of Jalen Brooks\?/)).toBeInTheDocument();
  });

  it("also finds stories tagged with players merged into this one", async () => {
    mockPlayer.mockResolvedValue(
      player(playerData({ mergedIds: [100003, 100009] })),
    );
    mockStories.mockResolvedValue({ data: [] });
    await content("jalen-brooks-100000");
    expect(mockStories).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          keys: ["redshirt:100000", "redshirt:100003", "redshirt:100009"],
        },
      }),
    );
  });

  it("shows the stories that tag the player", async () => {
    mockStories.mockResolvedValue({
      data: [
        {
          _id: "p1",
          title: "Why the Broncos went after a portal QB",
          slug: "why-boise",
          excerpt: "A dek.",
          publishedAt: "2026-01-05T17:00:00.000Z",
          authors: [{ name: "Writer Six" }],
          tagNames: ["Transfer Portal"],
        },
        { _id: "p2", title: "Untitled notes", slug: "notes" },
        {
          _id: "p3",
          title: "Dated only",
          slug: "dated",
          publishedAt: "2026-01-04T17:00:00.000Z",
        },
      ],
    });
    render(await content("jalen-brooks-100000"));
    expect(mockStories).toHaveBeenCalledWith({
      query: "PLAYER_STORIES",
      params: { keys: ["redshirt:100000"] },
      perspective: "published",
      stega: false,
    });
    expect(
      screen.getByRole("heading", { name: "Stories" }),
    ).toBeInTheDocument();
    const lead = screen.getByRole("link", {
      name: "Why the Broncos went after a portal QB",
    });
    expect(lead).toHaveAttribute("href", "/why-boise");
    const article = lead.closest("article")!;
    expect(within(article).getByText("A dek.")).toBeInTheDocument();
    expect(within(article).getByText(/Writer Six ·/)).toBeInTheDocument();
    expect(within(article).getByText("Jan 5, 2026")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Untitled notes" }),
    ).toHaveAttribute("href", "/notes");
  });

  it("has no Stories section without tagged stories", async () => {
    mockStories.mockResolvedValueOnce({ data: null });
    render(await content("jalen-brooks-100000"));
    expect(screen.queryByRole("heading", { name: "Stories" })).toBeNull();
  });

  it("renders the skeleton", () => {
    const { container } = render(<PlayerProfileSkeleton />);
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
  });

  describe("a high school recruit", () => {
    const recruitDoc = (
      overrides: Partial<Parameters<typeof recruitment>[0]> = {},
    ) =>
      playerDoc({
        hsGradYear: 2027,
        sports: [
          playerSport({
            enrollments: [],
            recruitments: [
              recruitment({
                kind: "high_school",
                cycleYear: 2027,
                status: "entered",
                classAtEntry: undefined,
                origin: {},
                destination: undefined,
                events: [
                  {
                    id: 1,
                    type: "entered",
                    occurredAt: "2026-09-01T17:00:00.000Z",
                    superseded: false,
                  },
                  {
                    id: 2,
                    type: "committed",
                    occurredAt: "2026-10-01T17:00:00.000Z",
                    schoolName: "Idaho",
                    superseded: true,
                  },
                  {
                    id: 3,
                    type: "decommitted",
                    occurredAt: "2026-11-01T17:00:00.000Z",
                    schoolName: "Idaho",
                    superseded: false,
                  },
                ],
                ...overrides,
              }),
            ],
          }),
        ],
      });

    beforeEach(() => mockRecruiting.mockReturnValue(true));

    it("reads as recruiting, not the transfer portal", async () => {
      mockPlayer.mockResolvedValue(player(playerData({ doc: recruitDoc() })));
      const { container } = render(await content("jalen-brooks-100000"));
      // The trail is just the recruiting tracker: a recruit isn't in college yet.
      expect(
        screen.getByRole("navigation", { name: "Breadcrumb" }),
      ).toHaveTextContent(/^RecruitingJalen Brooks$/);
      // The class, as a year, spelled out on hover.
      const facts = container.querySelector("dl")!;
      expect(within(facts).getByTitle("Class of 2027")).toHaveTextContent(
        "2027",
      );
      // The move card goes from their high school, not a college.
      expect(screen.getByText("High school")).toBeInTheDocument();
      expect(screen.getByText("College")).toBeInTheDocument();
      expect(screen.getAllByText("Sentinel").length).toBeGreaterThan(0);
      // "Entered" is the portal's word: a recruit is uncommitted, on the card,
      // the journey, and the other recruits in the sidebar.
      expect(screen.getAllByText("Uncommitted")).toHaveLength(3);
      expect(screen.queryByText("Entered")).toBeNull();
      expect(
        screen.getByText("Recruiting since Jan 2, 2026"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/transfer/i)).toBeNull();
      // Their dropped commitment sits at the high school; nothing says "portal".
      expect(screen.getByText("Committed to Idaho")).toHaveClass(
        "line-through",
      );
      expect(screen.getByText("Decommitted from Idaho")).toBeInTheDocument();
      expect(screen.queryByText(/portal/i)).toBeNull();
      // The breadcrumb and sidebar point at the recruiting tracker, not the portal's.
      const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
      expect(within(crumbs).queryByText("Transfer Portal")).toBeNull();
      expect(
        within(crumbs).getByRole("link", { name: "Recruiting" }),
      ).toHaveAttribute("href", "/college/football/recruiting");
      expect(mockWire).toHaveBeenCalledWith("football", 2027, "high_school");
      expect(mockCycles).toHaveBeenCalledWith("football", "high_school");
      expect(
        screen.getByRole("heading", { name: "More quarterbacks in the class" }),
      ).toBeInTheDocument();
      // No "same school" list: a recruit's class isn't a school.
      expect(screen.queryByRole("heading", { name: /moves$/ })).toBeNull();
      // Another recruit reads high school → uncommitted, and links to the
      // tracker filtered to the position.
      const bo = screen.getByRole("link", { name: /Bo Cole/ });
      expect(bo).toHaveTextContent("QB · High school → uncommitted");
      expect(
        screen.getByRole("link", { name: /Full recruiting tracker/ }),
      ).toHaveAttribute("href", "/college/football/recruiting/2027?pos=QB");
    });

    it("names an unknown high school plainly, and says when they stopped being recruited", async () => {
      mockPlayer.mockResolvedValue(
        player(
          playerData({
            doc: {
              ...recruitDoc({
                status: "withdrawn",
                events: [
                  {
                    id: 1,
                    type: "entered",
                    occurredAt: "2026-09-01T17:00:00.000Z",
                    superseded: false,
                  },
                  {
                    id: 4,
                    type: "withdrew",
                    occurredAt: "2026-11-02T17:00:00.000Z",
                    superseded: false,
                  },
                ],
              }),
              highSchoolName: undefined,
            },
          }),
        ),
      );
      render(await content("jalen-brooks-100000"));
      // No high school on file: the card still says where they're coming from.
      expect(screen.getAllByText("High school")).toHaveLength(2);
      expect(screen.getByText("Undecided")).toBeInTheDocument();
      expect(screen.queryByText(/portal/i)).toBeNull();
    });

    it("says when a recruit stopped being recruited, at their high school", async () => {
      mockPlayer.mockResolvedValue(
        player(
          playerData({
            doc: recruitDoc({
              status: "withdrawn",
              events: [
                {
                  id: 1,
                  type: "entered",
                  occurredAt: "2026-09-01T17:00:00.000Z",
                  superseded: false,
                },
                {
                  id: 4,
                  type: "withdrew",
                  occurredAt: "2026-11-02T17:00:00.000Z",
                  superseded: false,
                },
              ],
            }),
          }),
        ),
      );
      render(await content("jalen-brooks-100000"));
      expect(screen.getByText("Stopped being recruited")).toBeInTheDocument();
    });

    it("titles and describes the page as a recruiting profile", async () => {
      mockPlayer.mockResolvedValue(player(playerData({ doc: recruitDoc() })));
      expect(
        await generateMetadata(params("jalen-brooks-100000")),
      ).toMatchObject({
        title: "Jalen Brooks College Football Recruiting Profile",
        description:
          "Jalen Brooks, a QB from Sentinel (Missoula, MT), is an uncommitted class of 2027 recruit. Offers, visits, and recruiting history.",
      });
      mockPlayer.mockResolvedValue(
        player(
          playerData({
            doc: recruitDoc({
              status: "committed",
              destination: { schoolId: "boise" },
            }),
          }),
        ),
      );
      expect(
        await generateMetadata(params("jalen-brooks-100000")),
      ).toMatchObject({
        description: expect.stringContaining(
          "committed to Boise State University in the class of 2027",
        ),
      });
      render(await content("jalen-brooks-100000"));
      expect(screen.getByText("Committed Jan 5, 2026")).toBeInTheDocument();
      expect(
        screen.getAllByText("Boise State University").length,
      ).toBeGreaterThan(0);
    });

    it("is hidden while recruiting isn't public, keeping a mixed player's transfers", async () => {
      mockRecruiting.mockReturnValue(false);
      mockPlayer.mockResolvedValue(player(playerData({ doc: recruitDoc() })));
      await expect(content("jalen-brooks-100000")).rejects.toThrow(
        "NEXT_NOT_FOUND",
      );
      expect(await generateMetadata(params("jalen-brooks-100000"))).toEqual({});

      // Recruited out of high school, then into the portal: only the transfer shows.
      const mixed = playerDoc({
        sports: [
          playerSport({
            recruitments: [
              recruitment(),
              recruitment({
                id: 9,
                kind: "high_school",
                cycleYear: 2023,
                status: "enrolled",
                origin: {},
              }),
            ],
          }),
        ],
      });
      mockPlayer.mockResolvedValue(player(playerData({ doc: mixed })));
      render(await content("jalen-brooks-100000"));
      expect(
        within(
          screen.getByRole("navigation", { name: "Breadcrumb" }),
        ).getByRole("link", { name: "Transfer Portal" }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Class of 2023/)).toBeNull();
    });
  });
});
