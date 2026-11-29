import type { ReactNode } from "react";

const { mockGetUserDisplayFields, mockFetchGlobalSeoSettings } = vi.hoisted(
  () => ({
    mockGetUserDisplayFields: vi.fn(),
    mockFetchGlobalSeoSettings: vi.fn(),
  }),
);

const {
  mockAuthProtect,
  mockGetSportIdBySlug,
  mockGetVoterBallots,
  mockRequireVotingSeasonInfo,
  mockGetPollBySportAndSlug,
  mockResolveWeekIdForLegacyWeek,
  mockArePollRankingsPublished,
  mockClientFetch,
  mockRedirect,
  mockConnection,
} = vi.hoisted(() => ({
  mockConnection: vi.fn(),
  mockAuthProtect: vi.fn(),
  mockGetSportIdBySlug: vi.fn(),
  mockGetVoterBallots: vi.fn(),
  mockRequireVotingSeasonInfo: vi.fn(),
  mockGetPollBySportAndSlug: vi.fn(),
  mockResolveWeekIdForLegacyWeek: vi.fn(),
  mockArePollRankingsPublished: vi.fn(),
  mockClientFetch: vi.fn(),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("@redshirt-sports/auth/server", () => ({
  auth: { protect: mockAuthProtect },
}));

vi.mock("@redshirt-sports/db/queries", () => ({
  getUserDisplayFields: (id: string) => mockGetUserDisplayFields(id),
  getSportIdBySlug: mockGetSportIdBySlug,
  getVoterBallots: mockGetVoterBallots,
  requireVotingSeasonInfo: mockRequireVotingSeasonInfo,
  getPollBySportAndSlug: mockGetPollBySportAndSlug,
  resolveWeekIdForLegacyWeek: mockResolveWeekIdForLegacyWeek,
  arePollRankingsPublished: mockArePollRankingsPublished,
}));

vi.mock("@redshirt-sports/sanity/client", () => ({
  client: { fetch: mockClientFetch },
  urlFor: () => ({
    width: () => ({
      height: () => ({ url: () => "logo.png" }),
      url: () => "wordmark.png",
    }),
  }),
}));

vi.mock("@/lib/global-seo-settings", () => ({
  fetchGlobalSeoSettings: () => mockFetchGlobalSeoSettings(),
}));

vi.mock("@/lib/rankings-widget-data", () => ({
  pollDivisionLabel: (division: string) => division.toUpperCase(),
}));

vi.mock("@/components/rankings/ballot-share", () => ({
  BallotShare: ({
    input,
    pollUrl,
  }: {
    input: { poll: string; voterName: string };
    pollUrl: string;
  }) => (
    <div
      data-testid="ballot-share"
      data-input={JSON.stringify(input)}
      data-poll-url={pollUrl}
    >
      {input.poll} ballot by {input.voterName}
    </div>
  ),
}));

vi.mock("@redshirt-sports/sanity/queries", () => ({
  schoolsByIdQuery: "schoolsByIdQuery",
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

vi.mock("next/server", () => ({
  connection: mockConnection,
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/components/sanity-image", () => ({
  __esModule: true,
  default: () => <img alt="" />,
}));

import { render, screen } from "@testing-library/react";
import { Suspense } from "react";

import VoteConfirmationPage, {
  VoteConfirmationContent,
  VoteConfirmationSkeleton,
} from "@/app/(auth)/(vote)/vote/college/[sport]/[division]/confirmation/page";

describe("VoteConfirmationContent", () => {
  beforeEach(() => {
    mockConnection.mockReset().mockResolvedValue(undefined);
    mockAuthProtect.mockReset().mockResolvedValue({ userId: "user-1" });
    mockGetSportIdBySlug.mockReset().mockResolvedValue("sport_football");
    mockRequireVotingSeasonInfo.mockReset().mockResolvedValue({
      sportId: "sport_football",
      year: 2025,
      votingWeek: 1,
      weekId: "week-1",
      isPreseason: false,
      isRegularSeason: true,
      isPostseason: false,
    });
    mockGetVoterBallots.mockReset();
    mockGetPollBySportAndSlug.mockReset().mockResolvedValue({ id: "poll-1" });
    mockResolveWeekIdForLegacyWeek.mockReset().mockResolvedValue("week-1");
    mockArePollRankingsPublished.mockReset().mockResolvedValue(false);
    mockClientFetch.mockReset();
    mockRedirect.mockClear();
    mockGetUserDisplayFields.mockReset().mockResolvedValue({
      firstName: "Chuck",
      lastName: "Burton",
      organization: "College Sports Journal",
      organizationRole: null,
    });
    mockFetchGlobalSeoSettings.mockReset().mockResolvedValue(null);
  });

  it("builds the share image from logos, the wordmark, and a missing voter profile", async () => {
    mockGetUserDisplayFields.mockResolvedValue(undefined);
    mockFetchGlobalSeoSettings.mockResolvedValue({
      footerLogoDarkMode: { asset: { _ref: "image-wordmark" } },
    });
    mockGetVoterBallots.mockResolvedValue([
      {
        teamId: "school-1",
        rank: 1,
        points: 25,
        userId: "user-1",
        division: "fcs",
        week: 1,
        year: 2025,
        id: "1",
        createdAt: new Date(),
      },
    ]);
    mockClientFetch.mockResolvedValue([
      {
        _id: "school-1",
        shortName: null,
        abbreviation: null,
        name: null,
        image: { asset: { _ref: "image-logo" } },
      },
    ]);

    const ui = await VoteConfirmationContent({
      params: Promise.resolve({ sport: "football", division: "fcs" }),
    });
    render(ui as ReactNode);

    const share = screen.getByTestId("ballot-share");
    expect(JSON.parse(share.dataset.input ?? "{}")).toEqual({
      poll: "FCS",
      season: 2025,
      week: 1,
      voterName: "",
      voterOutlet: "",
      teams: [{ rank: 1, name: "", abbreviation: "", logoUrl: "logo.png" }],
      wordmarkUrl: "wordmark.png",
    });
    expect(share.dataset.pollUrl).toBe(
      "http://localhost:3000/college/football/rankings/fcs",
    );
  });

  it("renders at request time before reading the current season", async () => {
    mockGetVoterBallots.mockResolvedValue([]);

    await expect(
      VoteConfirmationContent({
        params: Promise.resolve({ sport: "football", division: "fcs" }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mockConnection).toHaveBeenCalledTimes(1);
    expect(mockConnection.mock.invocationCallOrder[0]).toBeLessThan(
      mockRequireVotingSeasonInfo.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("redirects back to vote page when there is no ballot", async () => {
    mockGetVoterBallots.mockResolvedValue([]);

    await expect(
      VoteConfirmationContent({
        params: Promise.resolve({ sport: "football", division: "fbs" }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/vote/college/football/fbs");
  });

  it("renders submitted schools when a ballot exists", async () => {
    mockGetVoterBallots.mockResolvedValue([
      {
        teamId: "school-1",
        rank: 1,
        points: 25,
        userId: "user-1",
        division: "fbs",
        week: 1,
        year: 2025,
        id: "1",
        createdAt: new Date(),
      },
      {
        teamId: "school-2",
        rank: 2,
        points: 24,
        userId: "user-1",
        division: "fbs",
        week: 1,
        year: 2025,
        id: "2",
        createdAt: new Date(),
      },
    ]);
    mockClientFetch.mockResolvedValue([
      {
        _id: "school-1",
        shortName: "Alabama",
        abbreviation: "ALA",
        name: "Alabama",
        image: null,
      },
      {
        _id: "school-2",
        shortName: "Georgia",
        abbreviation: "UGA",
        name: "Georgia",
        image: null,
      },
    ]);

    const ui = await VoteConfirmationContent({
      params: Promise.resolve({ sport: "football", division: "fbs" }),
    });
    render(ui as ReactNode);

    expect(
      screen.getByText(/Your Football Bowl Subdivision/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/1\. Alabama/)).toBeInTheDocument();
    expect(screen.getByText(/2\. Georgia/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edit ballot/i })).toHaveAttribute(
      "href",
      "/vote/college/football/fbs?edit=1",
    );
    expect(
      screen.getByText(/until this week's rankings are published/i),
    ).toBeInTheDocument();
    expect(screen.getByTestId("ballot-share")).toHaveTextContent(
      "FBS ballot by Chuck Burton",
    );
  });

  it("hides the edit CTA after rankings are published", async () => {
    mockArePollRankingsPublished.mockResolvedValue(true);
    mockGetVoterBallots.mockResolvedValue([
      {
        teamId: "school-1",
        rank: 1,
        points: 25,
        userId: "user-1",
        division: "fbs",
        week: 1,
        year: 2025,
        id: "1",
        createdAt: new Date(),
      },
    ]);
    mockClientFetch.mockResolvedValue([
      {
        _id: "school-1",
        shortName: "Alabama",
        abbreviation: "ALA",
        name: "Alabama",
        image: null,
      },
    ]);

    const ui = await VoteConfirmationContent({
      params: Promise.resolve({ sport: "football", division: "fbs" }),
    });
    render(ui as ReactNode);

    expect(
      screen.queryByRole("link", { name: /Edit ballot/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/rankings have been published/i),
    ).toBeInTheDocument();
  });

  it("does not lock the ballot when the week cannot be resolved", async () => {
    mockResolveWeekIdForLegacyWeek.mockResolvedValue(null);
    mockGetVoterBallots.mockResolvedValue([
      {
        teamId: "school-1",
        rank: 1,
        points: 25,
        userId: "user-1",
        division: "fbs",
        week: 1,
        year: 2025,
        id: "1",
        createdAt: new Date(),
      },
    ]);
    mockClientFetch.mockResolvedValue([
      {
        _id: "school-1",
        shortName: "Alabama",
        abbreviation: "ALA",
        name: "Alabama",
        image: null,
      },
    ]);

    const ui = await VoteConfirmationContent({
      params: Promise.resolve({ sport: "football", division: "fbs" }),
    });
    render(ui as ReactNode);
    expect(
      screen.getByRole("link", { name: /Edit ballot/i }),
    ).toBeInTheDocument();
  });

  it("streams the ballot behind Suspense, outside the static shell", () => {
    const params = Promise.resolve({ sport: "football", division: "fbs" });
    const ui = VoteConfirmationPage({ params });
    expect(ui.type).toBe(Suspense);
    expect(ui.props.children.type).toBe(VoteConfirmationContent);
    expect(ui.props.children.props.params).toBe(params);
    expect(ui.props.fallback.type).toBe(VoteConfirmationSkeleton);
  });

  it("reserves the ballot's space while it streams in", () => {
    render(<VoteConfirmationSkeleton />);

    const skeleton = screen.getByTestId("vote-confirmation-skeleton");
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    // One placeholder per ranked team, plus the 4:5 share preview box.
    expect(skeleton.querySelectorAll(".h-16.w-16")).toHaveLength(25);
    expect(skeleton.querySelector(".aspect-\\[4\\/5\\]")).not.toBeNull();
  });

  it("falls back to school name and unknown sport or division labels", async () => {
    mockGetVoterBallots.mockResolvedValue([
      {
        teamId: "school-1",
        rank: 1,
        points: 25,
        userId: "user-1",
        division: "custom-division",
        week: 1,
        year: 2025,
        id: "1",
        createdAt: new Date(),
      },
    ]);
    mockClientFetch.mockResolvedValue([
      {
        _id: "school-1",
        shortName: null,
        abbreviation: null,
        name: "Custom School",
        image: null,
      },
    ]);
    mockGetSportIdBySlug.mockResolvedValue(null);

    const ui = await VoteConfirmationContent({
      params: Promise.resolve({
        sport: "custom-sport",
        division: "custom-division",
      }),
    });
    render(ui as ReactNode);

    expect(
      screen.getByText(/Your custom-division custom-sport Top 25 Vote is In!/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/1\. Custom School/)).toBeInTheDocument();
  });

  it("uses abbreviation when shortName is missing", async () => {
    mockGetVoterBallots.mockResolvedValue([
      {
        teamId: "school-1",
        rank: 1,
        points: 25,
        userId: "user-1",
        division: "fbs",
        week: 1,
        year: 2025,
        id: "1",
        createdAt: new Date(),
      },
    ]);
    mockClientFetch.mockResolvedValue([
      {
        _id: "school-1",
        shortName: null,
        abbreviation: "ALA",
        name: "Alabama",
        image: null,
      },
    ]);

    const ui = await VoteConfirmationContent({
      params: Promise.resolve({ sport: "football", division: "fbs" }),
    });
    render(ui as ReactNode);
    expect(screen.getByText(/1\. ALA/)).toBeInTheDocument();
  });
});
