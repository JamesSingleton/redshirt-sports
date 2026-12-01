import {
  playerData,
  playerDoc,
  playerSport,
  recruitment,
} from "../helpers/portal-player";

const {
  mockPublic,
  mockRecruiting,
  mockPlayer,
  mockBotId,
  mockLimit,
  mockCreate,
  mockCapture,
  mockHeaders,
} = vi.hoisted(() => ({
  mockPublic: vi.fn(),
  mockRecruiting: vi.fn(),
  mockPlayer: vi.fn(),
  mockBotId: vi.fn(),
  mockLimit: vi.fn(),
  mockCreate: vi.fn(),
  mockCapture: vi.fn(),
  mockHeaders: vi.fn(),
}));

vi.mock("@/lib/portal-data", () => ({
  portalIsPublic: mockPublic,
  recruitingIsPublic: mockRecruiting,
  getCachedPortalPlayer: mockPlayer,
}));
vi.mock("botid/server", () => ({ checkBotId: mockBotId }));
vi.mock("@/server/ratelimit", () => ({
  portalSubmissionRatelimit: { limit: mockLimit },
}));
vi.mock("@redshirt-sports/db/queries", () => ({
  createPlayerSubmission: mockCreate,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: mockCapture }));
vi.mock("next/headers", () => ({ headers: mockHeaders }));

import { submitPlayerFilm } from "@/actions/submit-player-film";

const valid = {
  playerId: "100000",
  submitterRole: "parent",
  submitterName: "Test Parent",
  submitterEmail: "Parent@Example.test",
  url: " https://www.hudl.com/video/3/1/senior ",
  title: "Senior highlights",
  kind: "highlights",
  postedOn: "2026-11-17",
};

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const idle = { status: "idle" as const };
const submit = (values: Record<string, string> = valid) =>
  submitPlayerFilm(idle, form(values));

describe("submitPlayerFilm", () => {
  beforeEach(() => {
    mockPublic.mockReturnValue(true);
    mockRecruiting.mockReturnValue(true);
    mockPlayer.mockResolvedValue({ kind: "player", data: playerData() });
    mockBotId.mockResolvedValue({ isBot: false });
    mockLimit.mockResolvedValue({ success: true });
    mockCreate.mockResolvedValue({ id: 1 });
    mockHeaders.mockResolvedValue(
      new Headers({ "x-forwarded-for": "203.0.113.7" }),
    );
  });
  afterEach(() => vi.clearAllMocks());

  it("stores film for the player the page names, from the published profile", async () => {
    expect(await submit({ ...valid, playerName: "Someone Else" })).toEqual({
      status: "sent",
      message:
        "Thanks. An editor will review this before anything appears on the site.",
    });
    expect(mockPlayer).toHaveBeenCalledWith(100000);
    expect(mockCreate).toHaveBeenCalledWith({
      submitterRole: "parent",
      submitterName: "Test Parent",
      submitterEmail: "parent@example.test",
      payload: {
        v: 2,
        type: "film",
        playerId: 100000,
        playerName: "Jalen Brooks",
        sportSlug: "football",
        url: "https://www.hudl.com/video/3/1/senior",
        title: "Senior highlights",
        kind: "highlights",
        postedOn: "2026-11-17",
      },
    });
    expect(mockLimit).toHaveBeenCalledWith("ip:203.0.113.7");
    expect(mockLimit).toHaveBeenCalledWith("email:parent@example.test");
  });

  it("names the fields to fix, keeping what they typed", async () => {
    const result = await submit({
      ...valid,
      url: "https://example.org/v/1",
      kind: "",
      submitterEmail: "nope",
    });
    expect(result).toMatchObject({
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: {
        url: "Film must be on Hudl, YouTube, X, Instagram, MaxPreps, or Vimeo.",
        kind: "Pick what kind of film it is.",
        submitterEmail: "Enter a valid email address.",
      },
      values: { url: "https://example.org/v/1" },
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("refuses a player that isn't on the site, or has no sport", async () => {
    for (const page of [
      null,
      { kind: "redirect", id: 1, slug: "x" },
      { kind: "player", data: playerData({ doc: playerDoc({ sports: [] }) }) },
    ]) {
      mockPlayer.mockResolvedValueOnce(page);
      expect(await submit()).toMatchObject({
        status: "error",
        message: "We couldn't find that player. Reload the page and try again.",
      });
    }
    // A malformed id never reaches the cache.
    mockPlayer.mockClear();
    expect((await submit({ ...valid, playerId: "1e400" })).status).toBe(
      "error",
    );
    expect(mockPlayer).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("turns away scripts, bots, floods, and a closed portal", async () => {
    // The honeypot gets a fake thank-you and nothing stored.
    expect((await submit({ ...valid, website: "x" })).status).toBe("sent");
    mockBotId.mockResolvedValueOnce({ isBot: true });
    expect((await submit()).message).toMatch(/couldn't verify/);
    mockLimit.mockResolvedValueOnce({ success: false });
    expect((await submit()).message).toMatch(/a lot of submissions/);
    expect(mockCreate).not.toHaveBeenCalled();
    mockPublic.mockReturnValueOnce(false);
    expect((await submit()).message).toBe("Submissions aren't open yet.");
  });

  it("reports a failed save", async () => {
    mockCreate.mockRejectedValueOnce(new Error("db down"));
    expect((await submit()).message).toBe(
      "Something went wrong on our end. Please try again.",
    );
    expect(mockCapture).toHaveBeenCalled();
  });

  it("takes a high school recruit's film only from a parent or coach", async () => {
    const recruit = {
      kind: "player",
      data: playerData({
        doc: playerDoc({
          sports: [
            playerSport({
              recruitments: [recruitment({ kind: "high_school", origin: {} })],
            }),
          ],
        }),
      }),
    };
    mockPlayer.mockResolvedValue(recruit);
    expect(await submit({ ...valid, submitterRole: "player" })).toMatchObject({
      status: "error",
      errors: {
        submitterRole:
          "For a high school player, film has to come from a parent or guardian, or a coach.",
      },
    });
    expect(mockCreate).not.toHaveBeenCalled();
    expect((await submit({ ...valid, submitterRole: "coach" })).status).toBe(
      "sent",
    );

    // While recruiting isn't public, a recruit-only player isn't on the site.
    mockRecruiting.mockReturnValue(false);
    expect((await submit()).message).toBe(
      "We couldn't find that player. Reload the page and try again.",
    );
  });
});
