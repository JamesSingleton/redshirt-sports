const {
  mockPublic,
  mockBotId,
  mockLimit,
  mockCreate,
  mockCapture,
  mockHeaders,
  mockLookup,
} = vi.hoisted(() => ({
  mockPublic: vi.fn(),
  mockBotId: vi.fn(),
  mockLimit: vi.fn(),
  mockCreate: vi.fn(),
  mockCapture: vi.fn(),
  mockHeaders: vi.fn(),
  mockLookup: vi.fn(),
}));

vi.mock("@/lib/portal-data", () => ({ portalIsPublic: mockPublic }));
vi.mock("botid/server", () => ({ checkBotId: mockBotId }));
vi.mock("@/server/ratelimit", () => ({
  portalSubmissionRatelimit: { limit: mockLimit },
}));
vi.mock("@redshirt-sports/db/queries", () => ({
  createPlayerSubmission: mockCreate,
  lookupSubmissionSchools: mockLookup,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: mockCapture }));
vi.mock("next/headers", () => ({ headers: mockHeaders }));

import { submitPortalMove } from "@/actions/submit-portal-move";

const valid = {
  submitterRole: "coach",
  submitterName: "Test Coach",
  submitterEmail: "Coach@Example.test",
  playerFirstName: "Test",
  playerLastName: "Player",
  sportSlug: "football",
  currentSchool: "Montana",
  move: "committed",
  destinationSchool: "Boise State",
};

const submit = (values: Record<string, unknown> = valid) =>
  submitPortalMove(values);

describe("submitPortalMove", () => {
  beforeEach(() => {
    mockPublic.mockReturnValue(true);
    mockBotId.mockResolvedValue({ isBot: false });
    mockLimit.mockResolvedValue({ success: true });
    mockCreate.mockResolvedValue({ id: 1 });
    mockLookup.mockResolvedValue({ schools: new Map(), highSchool: null });
    mockHeaders.mockResolvedValue(
      new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }),
    );
  });
  afterEach(() => vi.clearAllMocks());

  it("stores a valid submission in the inbox, normalized", async () => {
    expect(await submit()).toEqual({
      status: "sent",
      message:
        "Thanks. An editor will review this before anything appears on the site.",
    });
    expect(mockCreate).toHaveBeenCalledWith({
      submitterRole: "coach",
      submitterName: "Test Coach",
      submitterEmail: "coach@example.test",
      payload: {
        v: 3,
        type: "move",
        playerFirstName: "Test",
        playerLastName: "Player",
        sportSlug: "football",
        currentSchool: "Montana",
        move: "committed",
        destinationSchool: "Boise State",
      },
    });
    // Limited by IP (the first hop) and by email.
    expect(mockLimit).toHaveBeenCalledWith("ip:203.0.113.7");
    expect(mockLimit).toHaveBeenCalledWith("email:coach@example.test");
  });

  it("gives a filled honeypot a fake thank-you and stores nothing", async () => {
    expect((await submit({ ...valid, website: "spam.example" })).status).toBe(
      "sent",
    );
    expect(mockBotId).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("turns away what BotID flags as a bot", async () => {
    mockBotId.mockResolvedValueOnce({ isBot: true });
    const result = await submit();
    expect(result).toMatchObject({
      status: "error",
      message: expect.stringContaining("couldn't verify"),
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("returns a message per field", async () => {
    const result = await submit({
      ...valid,
      submitterEmail: "nope",
      destinationSchool: "",
      link: "http://insecure.example",
    });
    expect(result).toMatchObject({
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: {
        submitterEmail: "Enter a valid email address.",
        destinationSchool: "Which school did they commit to?",
        link: "The link must start with https://",
      },
    });
    // Only the first message for a field.
    const empty = await submit({});
    expect(empty.errors?.playerFirstName).toBe(
      "The player's first name is required.",
    );
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("refuses anything but an object", async () => {
    for (const input of [null, "text", ["a"], 4]) {
      expect((await submitPortalMove(input)).status).toBe("error");
    }
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("can't be sent as an older version to skip today's checks", async () => {
    const result = await submit({ ...valid, v: 1, position: "Point guard" });
    expect(result.errors?.position).toBe("Pick a position for the sport.");
  });

  it("stores the details and drops fields it doesn't know", async () => {
    await submit({
      ...valid,
      classYear: "JR",
      heightIn: "74",
      isGradTransfer: true,
      matchedPlayerId: 7,
      status: "accepted",
    });
    const payload = mockCreate.mock.calls[0]![0].payload;
    expect(payload).toMatchObject({
      classYear: "JR",
      heightIn: 74,
      isGradTransfer: true,
    });
    expect(payload).not.toHaveProperty("matchedPlayerId");
    expect(payload).not.toHaveProperty("status");
  });

  it("takes picked schools' names from our lists, not the browser", async () => {
    mockLookup.mockResolvedValue({
      schools: new Map([
        ["school-montana", "University of Montana"],
        ["school-boise", "Boise State University"],
      ]),
      highSchool: { id: 12, name: "Bishop Gorman" },
    });
    await submit({
      ...valid,
      currentSchoolId: "school-montana",
      currentSchool: "<script>",
      destinationSchoolId: "school-boise",
      highSchoolId: "12",
      highSchool: "Anything",
    });
    expect(mockLookup).toHaveBeenCalledWith({
      schoolIds: ["school-montana", "school-boise"],
      highSchoolId: 12,
    });
    expect(mockCreate.mock.calls[0]![0].payload).toMatchObject({
      currentSchool: "University of Montana",
      destinationSchool: "Boise State University",
      highSchool: "Bishop Gorman",
    });
  });

  it("refuses a school id we don't have, and adds nothing", async () => {
    const result = await submit({
      ...valid,
      currentSchoolId: "made-up",
      destinationSchoolId: "also-made-up",
      highSchoolId: "999",
    });
    expect(result).toMatchObject({
      status: "error",
      errors: {
        currentSchool: "Pick the school again.",
        destinationSchool: "Pick the school again.",
        highSchool: "Pick the high school again.",
      },
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("keeps a typed school that isn't on our lists as text", async () => {
    await submit({
      ...valid,
      currentSchool: "Carroll College",
      highSchool: "Helena High",
    });
    expect(mockCreate.mock.calls[0]![0].payload).toMatchObject({
      currentSchool: "Carroll College",
      highSchool: "Helena High",
    });
    expect(mockCreate.mock.calls[0]![0].payload).not.toHaveProperty(
      "highSchoolId",
    );
  });

  it("rate limits by IP and by email", async () => {
    mockLimit.mockResolvedValueOnce({ success: false });
    expect(await submit()).toMatchObject({
      status: "error",
      message: expect.stringContaining("try again in an hour"),
    });
    mockLimit
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false });
    expect((await submit()).status).toBe("error");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("fails open when the limiter is down, and copes without an IP", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockLimit.mockRejectedValue(new Error("redis down"));
    mockHeaders.mockResolvedValueOnce(new Headers());
    expect((await submit()).status).toBe("sent");
    expect(mockLimit).toHaveBeenCalledWith("ip:unknown");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("reports a database failure without losing the form", async () => {
    mockCreate.mockRejectedValueOnce(new Error("db down"));
    expect(await submit()).toMatchObject({
      status: "error",
      message: "Something went wrong on our end. Please try again.",
    });
    expect(mockCapture).toHaveBeenCalled();
  });

  it("is closed while the portal is hidden", async () => {
    mockPublic.mockReturnValue(false);
    expect(await submit()).toEqual({
      status: "error",
      message: "Submissions aren't open yet.",
    });
    expect(mockBotId).not.toHaveBeenCalled();
  });
});
