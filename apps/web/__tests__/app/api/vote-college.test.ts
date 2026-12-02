import {
  ballotBody,
  eligibleSanityIds,
  sampleBallotEntry,
  schoolIdMap,
  seasonInfoInSeason,
  seasonInfoOffSeason,
  TEST_POLL_ID,
  TEST_USER_ID,
  TEST_WEEK_ID,
  testPoll,
  voteParams,
} from "../../helpers/vote-fixtures";

const {
  mockAuth,
  mockGetSportIdBySlug,
  mockGetPollBySportAndSlug,
  mockIsUserAssignedToPoll,
  mockHasVoterVoted,
  mockResolveWeekIdForLegacyWeek,
  mockGetSchoolsBySanityIds,
  mockGetBallotEligibleSanityIds,
  mockSubmitBallot,
  mockUpdateBallot,
  mockArePollRankingsPublished,
  mockGetVoterBallots,
  mockRequireVotingSeasonInfo,
  mockAnalyticsCapture,
  mockSentryCapture,
  PollWeekLockedError,
} = vi.hoisted(() => {
  class PollWeekLockedError extends Error {
    constructor(
      message = "Voting is closed for this week because rankings have been published",
    ) {
      super(message);
      this.name = "PollWeekLockedError";
    }
  }
  return {
    mockAuth: vi.fn(),
    mockGetSportIdBySlug: vi.fn(),
    mockGetPollBySportAndSlug: vi.fn(),
    mockIsUserAssignedToPoll: vi.fn(),
    mockHasVoterVoted: vi.fn(),
    mockResolveWeekIdForLegacyWeek: vi.fn(),
    mockGetSchoolsBySanityIds: vi.fn(),
    mockGetBallotEligibleSanityIds: vi.fn(),
    mockSubmitBallot: vi.fn(),
    mockUpdateBallot: vi.fn(),
    mockArePollRankingsPublished: vi.fn(),
    mockGetVoterBallots: vi.fn(),
    mockRequireVotingSeasonInfo: vi.fn(),
    mockAnalyticsCapture: vi.fn(),
    mockSentryCapture: vi.fn(),
    PollWeekLockedError,
  };
});

vi.mock("@redshirt-sports/auth/server", () => ({
  auth: mockAuth,
}));

vi.mock("@redshirt-sports/db/queries", () => ({
  getSportIdBySlug: mockGetSportIdBySlug,
  getPollBySportAndSlug: mockGetPollBySportAndSlug,
  isUserAssignedToPoll: mockIsUserAssignedToPoll,
  hasBallotForPollWeek: mockHasVoterVoted,
  resolveWeekIdForLegacyWeek: mockResolveWeekIdForLegacyWeek,
  getSchoolsBySanityIds: mockGetSchoolsBySanityIds,
  submitBallot: mockSubmitBallot,
  updateBallot: mockUpdateBallot,
  arePollRankingsPublished: mockArePollRankingsPublished,
  getVoterBallotForPollWeek: mockGetVoterBallots,
  requireVotingSeasonInfo: mockRequireVotingSeasonInfo,
  PollWeekLockedError,
}));

vi.mock("@redshirt-sports/analytics/server", () => ({
  analytics: { capture: mockAnalyticsCapture },
}));

vi.mock("@/lib/ballot-eligible-schools", () => ({
  getBallotEligibleSanityIds: mockGetBallotEligibleSanityIds,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: mockSentryCapture,
}));

import {
  GET,
  PATCH,
  POST,
} from "@/app/api/vote/college/[sport]/rankings/[division]/route";

function postRequest(body: unknown) {
  return new Request(
    "http://localhost/api/vote/college/football/rankings/fbs",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

function patchRequest(body: unknown) {
  return new Request(
    "http://localhost/api/vote/college/football/rankings/fbs",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

function getRequest() {
  return new Request(
    "http://localhost/api/vote/college/football/rankings/fbs",
    { method: "GET" },
  );
}

function expectedEntries() {
  return Array.from({ length: 25 }, (_, i) => ({
    schoolId: `db-school-${i + 1}`,
    rank: i + 1,
    points: 25 - i,
  }));
}

function resetHappyPathMocks() {
  mockAuth.mockReset().mockResolvedValue({ userId: TEST_USER_ID });
  mockGetSportIdBySlug.mockReset().mockResolvedValue("sport_football");
  mockGetPollBySportAndSlug.mockReset().mockResolvedValue(testPoll);
  mockIsUserAssignedToPoll.mockReset().mockResolvedValue(true);
  mockHasVoterVoted.mockReset().mockResolvedValue(false);
  mockResolveWeekIdForLegacyWeek.mockReset().mockResolvedValue(TEST_WEEK_ID);
  mockGetSchoolsBySanityIds.mockReset().mockResolvedValue(schoolIdMap());
  mockGetBallotEligibleSanityIds
    .mockReset()
    .mockResolvedValue(eligibleSanityIds());
  mockSubmitBallot.mockReset().mockResolvedValue(undefined);
  mockUpdateBallot.mockReset().mockResolvedValue(undefined);
  mockArePollRankingsPublished.mockReset().mockResolvedValue(false);
  mockGetVoterBallots.mockReset().mockResolvedValue([]);
  mockRequireVotingSeasonInfo.mockReset().mockResolvedValue(seasonInfoInSeason);
  mockAnalyticsCapture.mockReset();
  mockSentryCapture.mockReset();
}

describe("POST /api/vote/college/[sport]/rankings/[division]", () => {
  beforeEach(() => {
    resetHappyPathMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(401);
  });

  it("returns 400 for invalid sport in URL", async () => {
    const res = await POST(postRequest(ballotBody({ sport: "baseball" })), {
      params: voteParams("baseball", "fbs"),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid sport/);
  });

  it("returns 400 for invalid division in URL", async () => {
    const res = await POST(postRequest(ballotBody({ division: "d1" })), {
      params: voteParams("football", "d1"),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid division/);
  });

  it("returns 400 when body sport mismatches URL", async () => {
    const res = await POST(
      postRequest(ballotBody({ sport: "mens-basketball" })),
      { params: voteParams() },
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Sport mismatch/);
  });

  it("returns 400 when body division mismatches URL", async () => {
    const res = await POST(postRequest(ballotBody({ division: "fcs" })), {
      params: voteParams(),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Division mismatch/);
  });

  it("returns 404 when poll is not found", async () => {
    mockGetPollBySportAndSlug.mockResolvedValue(null);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toMatch(/Poll not found/);
  });

  it("returns 403 when poll is inactive", async () => {
    mockGetPollBySportAndSlug.mockResolvedValue({
      ...testPoll,
      isActive: false,
    });
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/not currently accepting/i);
  });

  it("returns 403 when user is not assigned to the poll", async () => {
    mockIsUserAssignedToPoll.mockResolvedValue(false);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/not assigned/i);
  });

  it("returns 400 during off-season", async () => {
    mockRequireVotingSeasonInfo.mockResolvedValue(seasonInfoOffSeason);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.currentPeriod).toBe("off-season");
  });

  it("returns 400 when week cannot be resolved", async () => {
    mockResolveWeekIdForLegacyWeek.mockResolvedValue(null);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Unable to resolve week/);
  });

  it("returns 400 when ballot is incomplete", async () => {
    const res = await POST(
      postRequest({ sport: "football", division: "fbs", rank_1: "a" }),
      { params: voteParams() },
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Invalid request data");
  });

  it("returns 400 when ballot has duplicate teams", async () => {
    const res = await POST(
      postRequest(ballotBody({ rank_2: "sanity-school-1" })),
      { params: voteParams() },
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Invalid request data");
  });

  it("returns 409 when user already voted", async () => {
    mockHasVoterVoted.mockResolvedValue(true);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toMatch(/already voted/i);
  });

  it("returns 403 when rankings are already published", async () => {
    mockArePollRankingsPublished.mockResolvedValue(true);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/rankings have been published/i);
    expect(mockSubmitBallot).not.toHaveBeenCalled();
  });

  it("returns 403 when submitBallot rejects with PollWeekLockedError", async () => {
    mockSubmitBallot.mockRejectedValue(new PollWeekLockedError());
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/rankings have been published/i);
  });

  it("returns 400 for unknown Sanity school ids", async () => {
    mockGetSchoolsBySanityIds.mockResolvedValue(new Map());
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Unknown school id/);
  });

  it("returns 400 for ineligible schools", async () => {
    const map = schoolIdMap();
    map.set("sanity-school-1", {
      id: "db-school-1",
      top25Eligible: false,
    });
    mockGetSchoolsBySanityIds.mockResolvedValue(map);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/not eligible/i);
  });

  it("returns 400 for a school outside the poll's division", async () => {
    const eligible = eligibleSanityIds();
    eligible.delete("sanity-school-7");
    mockGetBallotEligibleSanityIds.mockResolvedValue(eligible);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/does not play in this poll's division/);
    expect(mockGetBallotEligibleSanityIds).toHaveBeenCalledWith(
      "football",
      "fbs",
    );
    expect(mockSubmitBallot).not.toHaveBeenCalled();
  });

  it("submits ballot and returns 200 on happy path", async () => {
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      success: true,
      sport: "football",
      division: "fbs",
      week: 1,
      year: 2025,
      voteCount: 25,
    });
    expect(mockSubmitBallot).toHaveBeenCalledWith({
      pollId: TEST_POLL_ID,
      userId: TEST_USER_ID,
      weekId: TEST_WEEK_ID,
      entries: expectedEntries(),
    });
    expect(mockAnalyticsCapture).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: TEST_USER_ID,
        event: "ballot_submitted",
        properties: expect.objectContaining({
          season_type: "regular_season",
        }),
      }),
    );
  });

  it("falls back to URL division when body omits division", async () => {
    const { division: _division, ...bodyWithoutDivision } = ballotBody();
    const res = await POST(postRequest(bodyWithoutDivision), {
      params: voteParams(),
    });
    expect(res.status).toBe(200);
    expect(mockGetPollBySportAndSlug).toHaveBeenCalledWith({
      sportId: "sport_football",
      slug: "fbs",
    });
  });

  it("records preseason season_type in analytics", async () => {
    mockRequireVotingSeasonInfo.mockResolvedValue({
      ...seasonInfoInSeason,
      isPreseason: true,
      isRegularSeason: false,
      isPostseason: false,
    });
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(200);
    expect(mockAnalyticsCapture).toHaveBeenCalledWith(
      expect.objectContaining({
        properties: expect.objectContaining({ season_type: "preseason" }),
      }),
    );
  });

  it("records postseason season_type in analytics", async () => {
    mockRequireVotingSeasonInfo.mockResolvedValue({
      ...seasonInfoInSeason,
      isPreseason: false,
      isRegularSeason: false,
      isPostseason: true,
    });
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(200);
    expect(mockAnalyticsCapture).toHaveBeenCalledWith(
      expect.objectContaining({
        properties: expect.objectContaining({ season_type: "postseason" }),
      }),
    );
  });

  it("returns 400 for Zod validation failures", async () => {
    const res = await POST(
      new Request("http://localhost/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sport: "football",
          division: "fbs",
          rank_1: 123,
        }),
      }),
      { params: voteParams() },
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Invalid request data");
    expect(body.details).toBeDefined();
  });

  it("returns 404 when sport lookup fails on POST", async () => {
    mockGetSportIdBySlug.mockResolvedValue(null);
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toMatch(/Sport not found/);
  });

  it("returns 409 when a concurrent submit hits the ballots unique constraint", async () => {
    mockSubmitBallot.mockRejectedValue(
      Object.assign(new Error("Failed query"), {
        cause: Object.assign(new Error("duplicate key value"), {
          code: "23505",
        }),
      }),
    );
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toMatch(/already voted/i);
  });

  it("returns 409 when the driver error itself is a unique violation", async () => {
    mockSubmitBallot.mockRejectedValue(
      Object.assign(new Error("duplicate key value"), { code: "23505" }),
    );
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(409);
  });

  it("returns 503 when no voting season is loaded", async () => {
    mockRequireVotingSeasonInfo.mockRejectedValue(
      new Error("No voting season is loaded for football."),
    );
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe("Voting is not open for this sport yet");
  });

  it("does not leak database error messages", async () => {
    mockSubmitBallot.mockRejectedValue(
      new Error('relation "ballots" does not exist'),
    );
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Internal server error");
    expect(mockSentryCapture).toHaveBeenCalled();
  });

  it("returns 400 for a malformed JSON body", async () => {
    const res = await POST(
      new Request("http://localhost/api/vote/college/football/rankings/fbs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not json",
      }),
      { params: voteParams() },
    );
    expect(res.status).toBe(400);
  });

  it("returns 500 for unexpected POST errors", async () => {
    mockSubmitBallot.mockRejectedValue("unexpected");
    const res = await POST(postRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Internal server error");
  });
});

describe("PATCH /api/vote/college/[sport]/rankings/[division]", () => {
  beforeEach(() => {
    resetHappyPathMocks();
    mockHasVoterVoted.mockResolvedValue(true);
  });

  it("updates an existing ballot when rankings are unpublished", async () => {
    const res = await PATCH(patchRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      success: true,
      message: "Ballot updated successfully",
      voteCount: 25,
    });
    expect(mockUpdateBallot).toHaveBeenCalledWith({
      pollId: TEST_POLL_ID,
      userId: TEST_USER_ID,
      weekId: TEST_WEEK_ID,
      entries: expectedEntries(),
    });
    expect(mockSubmitBallot).not.toHaveBeenCalled();
    expect(mockAnalyticsCapture).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ballot_updated",
      }),
    );
  });

  it("returns 404 when no ballot exists", async () => {
    mockHasVoterVoted.mockResolvedValue(false);
    const res = await PATCH(patchRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toMatch(/No ballot found/i);
    expect(mockUpdateBallot).not.toHaveBeenCalled();
  });

  it("returns 403 when rankings are already published", async () => {
    mockArePollRankingsPublished.mockResolvedValue(true);
    const res = await PATCH(patchRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/rankings have been published/i);
    expect(mockUpdateBallot).not.toHaveBeenCalled();
  });

  it("returns 403 when updateBallot rejects with PollWeekLockedError", async () => {
    mockUpdateBallot.mockRejectedValue(new PollWeekLockedError());
    const res = await PATCH(patchRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/rankings have been published/i);
  });

  it("returns 500 for unexpected PATCH errors", async () => {
    mockUpdateBallot.mockRejectedValue("unexpected");
    const res = await PATCH(patchRequest(ballotBody()), {
      params: voteParams(),
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Internal server error");
  });
});

describe("GET /api/vote/college/[sport]/rankings/[division]", () => {
  beforeEach(() => {
    resetHappyPathMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(401);
  });

  it("returns 403 when poll is inactive", async () => {
    mockGetPollBySportAndSlug.mockResolvedValue({
      ...testPoll,
      isActive: false,
    });
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(403);
  });

  it("returns 403 when user is not assigned", async () => {
    mockIsUserAssignedToPoll.mockResolvedValue(false);
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(403);
  });

  it("returns hasVoted false when no ballot exists", async () => {
    mockGetVoterBallots.mockResolvedValue([]);
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.hasVoted).toBe(false);
    expect(body.canEdit).toBe(false);
    expect(body.voteCount).toBe(0);
  });

  it("returns hasVoted true with votes when ballot exists", async () => {
    mockGetVoterBallots.mockResolvedValue([sampleBallotEntry]);
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.hasVoted).toBe(true);
    expect(body.canEdit).toBe(true);
    expect(body.voteCount).toBe(1);
    expect(body.votes).toHaveLength(1);
  });

  it("returns canEdit false when rankings are published", async () => {
    mockGetVoterBallots.mockResolvedValue([sampleBallotEntry]);
    mockArePollRankingsPublished.mockResolvedValue(true);
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.hasVoted).toBe(true);
    expect(body.canEdit).toBe(false);
  });

  it("reports no ballot and skips both reads when the week is missing on GET", async () => {
    mockResolveWeekIdForLegacyWeek.mockResolvedValue(null);
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.hasVoted).toBe(false);
    expect(body.canEdit).toBe(false);
    expect(mockArePollRankingsPublished).not.toHaveBeenCalled();
    expect(mockGetVoterBallots).not.toHaveBeenCalled();
  });

  it("uses the season's week id without resolving it again on GET", async () => {
    mockRequireVotingSeasonInfo.mockResolvedValue({
      ...seasonInfoInSeason,
      weekId: TEST_WEEK_ID,
    });
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(200);
    expect(mockResolveWeekIdForLegacyWeek).not.toHaveBeenCalled();
    expect(mockArePollRankingsPublished).toHaveBeenCalledWith({
      pollId: TEST_POLL_ID,
      weekId: TEST_WEEK_ID,
    });
  });

  it("returns 404 when poll is not found on GET", async () => {
    mockGetPollBySportAndSlug.mockResolvedValue(null);
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(404);
  });

  it("returns 404 when sport lookup fails on GET", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetSportIdBySlug.mockResolvedValue(null);
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toMatch(/Sport not found/);
    consoleSpy.mockRestore();
  });

  it("returns 500 for unexpected GET errors", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetVoterBallots.mockRejectedValue("unexpected");
    const res = await GET(getRequest(), { params: voteParams() });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Internal server error");
    consoleSpy.mockRestore();
  });
});
