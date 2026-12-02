import type { ReactNode } from "react";

const {
  mockAuthProtect,
  mockGetSportIdBySlug,
  mockUserCanVoteOnPoll,
  mockHasVoterVoted,
  mockRequireVotingSeasonInfo,
  mockSanityFetchPage,
  mockGetLatestVoterBallot,
  mockGetPollBySportAndSlug,
  mockResolveWeekIdForLegacyWeek,
  mockArePollRankingsPublished,
  mockGetVoterBallots,
  mockClientFetch,
  mockRedirect,
  mockNotFound,
  mockIsFlagEnabled,
} = vi.hoisted(() => ({
  mockIsFlagEnabled: vi.fn(),
  mockAuthProtect: vi.fn(),
  mockGetSportIdBySlug: vi.fn(),
  mockUserCanVoteOnPoll: vi.fn(),
  mockHasVoterVoted: vi.fn(),
  mockRequireVotingSeasonInfo: vi.fn(),
  mockSanityFetchPage: vi.fn(),
  mockGetLatestVoterBallot: vi.fn(),
  mockGetPollBySportAndSlug: vi.fn(),
  mockResolveWeekIdForLegacyWeek: vi.fn(),
  mockArePollRankingsPublished: vi.fn(),
  mockGetVoterBallots: vi.fn(),
  mockClientFetch: vi.fn(),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  mockNotFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@redshirt-sports/auth/server", () => ({
  auth: { protect: mockAuthProtect },
}));

vi.mock("@redshirt-sports/db/queries", () => ({
  getSportIdBySlug: mockGetSportIdBySlug,
  hasBallotForPollWeek: mockHasVoterVoted,
  requireVotingSeasonInfo: mockRequireVotingSeasonInfo,
  getLatestVoterBallot: mockGetLatestVoterBallot,
  getPollBySportAndSlug: mockGetPollBySportAndSlug,
  resolveWeekIdForLegacyWeek: mockResolveWeekIdForLegacyWeek,
  arePollRankingsPublished: mockArePollRankingsPublished,
  getVoterBallotForPollWeek: mockGetVoterBallots,
}));

vi.mock("@/lib/require-poll-voter", () => ({
  userCanVoteOnPoll: mockUserCanVoteOnPoll,
}));

vi.mock("@/lib/sanity-fetch", () => ({
  sanityFetchPage: mockSanityFetchPage,
}));

vi.mock("@/lib/draft-cache", () => ({
  draftAwareParamsPage: (
    params: Promise<{ sport: string; division: string }>,
    _fallback: unknown,
    render: (
      resolved: { sport: string; division: string },
      options: { perspective: string; stega: boolean },
    ) => Promise<unknown>,
  ) =>
    params.then((resolved) =>
      render(resolved, { perspective: "published", stega: false }),
    ),
}));

vi.mock("@redshirt-sports/sanity/live", () => ({
  PUBLISHED_FETCH_OPTIONS: {
    perspective: "published",
    stega: false,
  },
  getDynamicFetchOptions: vi.fn(),
  defineLive: vi.fn(),
}));

vi.mock("@redshirt-sports/sanity/client", () => ({
  client: { fetch: mockClientFetch },
}));

vi.mock("@redshirt-sports/sanity/queries", () => ({
  schoolsBySportAndSubgroupingStringQuery: "schoolsQuery",
  schoolsForVotesQuery: "schoolsForVotesQuery",
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
  notFound: mockNotFound,
}));

vi.mock("next/server", () => ({
  connection: vi.fn(),
}));

vi.mock("@redshirt-sports/analytics/flags", () => ({
  FLAGS: { top25BallotEditor: "top25-ballot-editor" },
  isFlagEnabled: mockIsFlagEnabled,
}));

vi.mock("@/components/legacy-ballot/vote-form-wrapper", () => ({
  CreateVoteFormWrapper: () => <div data-testid="legacy-create-ballot" />,
  EditVoteFormWrapper: () => <div data-testid="legacy-edit-ballot" />,
}));

vi.mock("@/components/vote-form-wrapper", () => ({
  __esModule: true,
  default: () => <div data-testid="vote-form-wrapper" />,
  CreateVoteFormWrapper: () => <div data-testid="vote-form-wrapper" />,
  EditVoteFormWrapper: () => <div data-testid="vote-form-wrapper" />,
}));

import { render, screen } from "@testing-library/react";

import VotePage, {
  VotePageAuth,
} from "@/app/(auth)/(vote)/vote/college/[sport]/[division]/page";

const divisionHeaders = [
  ["fcs", /Football Championship Subdivision/i],
  ["d2", /Division II/i],
  ["d3", /Division III/i],
  ["power-conferences", /Power Conferences/i],
  ["mid-major", /Mid-Major/i],
] as const;

const publishedOptions = { perspective: "published" as const, stega: false };

describe("VotePageAuth", () => {
  beforeEach(() => {
    mockAuthProtect.mockReset().mockResolvedValue({ userId: "user-1" });
    mockGetSportIdBySlug.mockReset().mockResolvedValue("sport_football");
    mockUserCanVoteOnPoll.mockReset().mockResolvedValue(true);
    mockHasVoterVoted.mockReset().mockResolvedValue(false);
    mockRequireVotingSeasonInfo.mockReset().mockResolvedValue({
      sportId: "sport_football",
      year: 2025,
      votingWeek: 1,
      weekId: "week-1",
      isPreseason: false,
      isRegularSeason: true,
      isPostseason: false,
    });
    mockSanityFetchPage.mockReset().mockResolvedValue({
      data: [{ _id: "school-1", shortName: "Alabama" }],
    });
    mockGetLatestVoterBallot.mockReset().mockResolvedValue([]);
    mockGetPollBySportAndSlug.mockReset().mockResolvedValue({
      id: "poll-1",
      isActive: true,
    });
    mockResolveWeekIdForLegacyWeek.mockReset().mockResolvedValue("week-1");
    mockArePollRankingsPublished.mockReset().mockResolvedValue(false);
    mockGetVoterBallots.mockReset().mockResolvedValue([]);
    mockClientFetch.mockReset().mockResolvedValue([]);
    mockRedirect.mockClear();
    mockNotFound.mockClear();
    mockIsFlagEnabled.mockReset().mockResolvedValue(true);
  });

  it("asks PostHog about the ballot editor for this voter, defaulting to off", async () => {
    await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
    });
    expect(mockIsFlagEnabled).toHaveBeenCalledWith(
      "top25-ballot-editor",
      "user-1",
      false,
    );
  });

  it("renders the legacy ballot when the editor flag is off", async () => {
    mockIsFlagEnabled.mockResolvedValue(false);
    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
    });
    render(ui as ReactNode);
    expect(screen.getByTestId("legacy-create-ballot")).toBeInTheDocument();
    expect(screen.queryByTestId("vote-form-wrapper")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Football Bowl Subdivision/i }),
    ).toBeInTheDocument();
  });

  it("renders the legacy edit ballot when the editor flag is off", async () => {
    mockIsFlagEnabled.mockResolvedValue(false);
    mockHasVoterVoted.mockResolvedValue(true);
    mockGetVoterBallots.mockResolvedValue([{ teamId: "school-1", rank: 1 }]);
    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
      searchParams: Promise.resolve({ edit: "1" }),
    });
    render(ui as ReactNode);
    expect(screen.getByTestId("legacy-edit-ballot")).toBeInTheDocument();
  });

  it("calls notFound when sport id is missing", async () => {
    mockGetSportIdBySlug.mockResolvedValue(null);
    await expect(
      VotePageAuth({
        sport: "football",
        division: "fbs",
        options: publishedOptions,
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("redirects home when user cannot vote on the poll", async () => {
    mockUserCanVoteOnPoll.mockResolvedValue(false);
    await expect(
      VotePageAuth({
        sport: "football",
        division: "fbs",
        options: publishedOptions,
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/");
  });

  it("redirects to confirmation when user already voted", async () => {
    mockHasVoterVoted.mockResolvedValue(true);
    await expect(
      VotePageAuth({
        sport: "football",
        division: "fbs",
        options: publishedOptions,
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/vote/college/football/fbs/confirmation");
  });

  it("renders the edit form when voted, unlocked, and edit=1", async () => {
    mockHasVoterVoted.mockResolvedValue(true);
    mockGetVoterBallots.mockResolvedValue([{ teamId: "school-1", rank: 1 }]);
    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
      searchParams: Promise.resolve({ edit: "1" }),
    });
    render(ui as ReactNode);
    expect(screen.getByTestId("vote-form-wrapper")).toBeInTheDocument();
  });

  it("redirects to confirmation when edit is requested after rankings publish", async () => {
    mockHasVoterVoted.mockResolvedValue(true);
    mockArePollRankingsPublished.mockResolvedValue(true);
    await expect(
      VotePageAuth({
        sport: "football",
        division: "fbs",
        options: publishedOptions,
        searchParams: Promise.resolve({ edit: "1" }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/vote/college/football/fbs/confirmation");
  });

  it("shows a closed message when rankings are published and the voter has no ballot", async () => {
    mockArePollRankingsPublished.mockResolvedValue(true);
    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
    });
    render(ui as ReactNode);
    expect(
      screen.getByText(/Voting is closed for this week/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Football Bowl Subdivision/i }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("vote-form-wrapper")).not.toBeInTheDocument();
  });

  it("shows a closed message without a header for unknown divisions", async () => {
    mockArePollRankingsPublished.mockResolvedValue(true);
    const ui = await VotePageAuth({
      sport: "football",
      division: "unknown-division",
      options: publishedOptions,
    });
    render(ui as ReactNode);
    expect(
      screen.getByText(/Voting is closed for this week/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("treats a missing poll or week as unpublished", async () => {
    mockGetPollBySportAndSlug.mockResolvedValue(null);
    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
    });
    render(ui as ReactNode);
    expect(screen.getByTestId("vote-form-wrapper")).toBeInTheDocument();
    expect(mockArePollRankingsPublished).not.toHaveBeenCalled();
  });

  it("does not query rankings when the week cannot be resolved", async () => {
    mockRequireVotingSeasonInfo.mockResolvedValue({
      ...(await mockRequireVotingSeasonInfo()),
      weekId: null,
    });
    mockResolveWeekIdForLegacyWeek.mockResolvedValue(null);
    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
    });
    render(ui as ReactNode);
    expect(screen.getByTestId("vote-form-wrapper")).toBeInTheDocument();
    expect(mockArePollRankingsPublished).not.toHaveBeenCalled();
  });

  it("renders the vote form when assigned and not yet voted", async () => {
    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
    });
    render(ui as ReactNode);

    expect(screen.getByTestId("vote-form-wrapper")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Football Bowl Subdivision/i }),
    ).toBeInTheDocument();
  });

  it("calls notFound when schools data is missing", async () => {
    mockSanityFetchPage.mockResolvedValue({ data: null });
    await expect(
      VotePageAuth({
        sport: "football",
        division: "fbs",
        options: publishedOptions,
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("renders vote form without header for unknown division", async () => {
    const ui = await VotePageAuth({
      sport: "football",
      division: "unknown-division",
      options: publishedOptions,
    });
    render(ui as ReactNode);
    expect(screen.getByTestId("vote-form-wrapper")).toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("calls notFound for invalid route params via VotePage", async () => {
    await expect(
      VotePage({
        params: Promise.resolve({ sport: "invalid-sport", division: "fbs" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("opens the vote page for a valid sport and division", async () => {
    await expect(
      VotePage({
        params: Promise.resolve({ sport: "football", division: "fbs" }),
        searchParams: Promise.resolve({}),
      }),
    ).resolves.toBeTruthy();
  });

  it.each(divisionHeaders)(
    "renders division header for %s",
    async (division, headingPattern) => {
      const ui = await VotePageAuth({
        sport: "football",
        division,
        options: publishedOptions,
      });
      render(ui as ReactNode);
      expect(
        screen.getByRole("heading", { name: headingPattern }),
      ).toBeInTheDocument();
    },
  );

  it("maps previous ballot schools with and without Sanity matches", async () => {
    mockGetLatestVoterBallot.mockResolvedValue([
      {
        id: "1",
        userId: "user-1",
        division: "fbs",
        week: 1,
        year: 2025,
        createdAt: new Date(),
        teamId: "school-1",
        rank: 1,
        points: 25,
      },
      {
        id: "2",
        userId: "user-1",
        division: "fbs",
        week: 1,
        year: 2025,
        createdAt: new Date(),
        teamId: "school-missing",
        rank: 2,
        points: 24,
      },
    ]);
    mockClientFetch.mockResolvedValue([
      {
        _id: "school-1",
        name: "Alabama",
        shortName: "Alabama",
        abbreviation: "ALA",
        nickname: "Crimson Tide",
        image: "https://example.com/alabama.png",
      },
    ]);

    const ui = await VotePageAuth({
      sport: "football",
      division: "fbs",
      options: publishedOptions,
    });
    render(ui as ReactNode);
    expect(screen.getByTestId("vote-form-wrapper")).toBeInTheDocument();
    expect(mockClientFetch).toHaveBeenCalled();
  });
});
