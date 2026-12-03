import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockSubmit, mockPublic } = vi.hoisted(() => ({
  mockSubmit: vi.fn(),
  mockPublic: vi.fn(),
}));

vi.mock("@/actions/submit-portal-move", () => ({
  submitPortalMove: mockSubmit,
}));
vi.mock("@/lib/portal-data", () => ({ portalIsPublic: mockPublic }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import SubmitPortalMovePage, {
  metadata,
} from "@/app/transfer-portal/submit/page";
import { SubmitForm } from "@/components/portal/submit-form";

const searches = vi.hoisted(() => ({
  searchColleges: vi.fn(),
  searchHighSchoolList: vi.fn(),
}));
vi.mock("@/actions/portal-school-search", () => searches);

const user = userEvent.setup();
/** Next, once a send in flight has settled. */
async function next() {
  const button = screen.getByRole("button", { name: /^Next/ });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
}
const heading = (name: string) =>
  screen.getByRole("heading", { level: 2, name });

async function choose(field: RegExp, option: RegExp | string) {
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}

/** Opens a school picker, searches, and picks a result or "Not listed". */
async function pick(field: RegExp, query: string, option: RegExp) {
  await user.click(screen.getByRole("button", { name: field }));
  await user.type(
    await screen.findByRole("combobox", { name: /^Search/ }),
    query,
  );
  await user.click(await screen.findByRole("option", { name: option }));
}

async function fillMove(move: RegExp, sport = "Football") {
  await user.click(screen.getByRole("radio", { name: move }));
  await user.click(screen.getByRole("radio", { name: sport }));
}

async function fillPlayer() {
  await user.type(screen.getByLabelText("First name"), "Test");
  await user.type(screen.getByLabelText("Last name"), "Player");
}

async function fillYou() {
  await user.click(screen.getByRole("radio", { name: "A coach" }));
  await user.type(screen.getByLabelText("Your name"), "Test Coach");
  await user.type(screen.getByLabelText("Your email"), "coach@example.test");
}

describe("report a move form", { timeout: 30_000 }, () => {
  beforeEach(() => {
    searches.searchColleges.mockResolvedValue([
      {
        id: "school-unr",
        name: "University of Nevada, Reno",
        shortName: "Nevada",
        logoUrl: "https://cdn.example.test/unr.png",
      },
      {
        id: "school-carroll",
        name: "Carroll College",
        shortName: null,
        logoUrl: null,
      },
    ]);
    searches.searchHighSchoolList.mockResolvedValue([
      { id: 3, name: "Bishop Gorman", city: "Las Vegas", state: "NV" },
      { id: 4, name: "Somewhere Prep", city: null, state: null },
    ]);
  });
  afterEach(() => {
    vi.clearAllMocks();
    // An answer a failed test didn't use mustn't reach the next one.
    mockSubmit.mockReset();
  });

  it("asks one step at a time and won't move on with gaps", async () => {
    render(<SubmitForm />);
    expect(heading("The move")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back/ })).toBeDisabled();
    await next();
    expect(screen.getByText("Pick what happened.")).toBeInTheDocument();
    expect(screen.getByText("Pick a sport.")).toBeInTheDocument();
    expect(heading("The move")).toBeInTheDocument();
    // Answering a question clears its message right away.
    await user.click(
      screen.getByRole("radio", { name: /Entered the transfer portal/ }),
    );
    expect(
      screen.queryByText("Pick what happened.", {
        selector: "[data-slot=field-error]",
      }),
    ).toBeNull();
    expect(
      screen.getByText("Pick a sport.", {
        selector: "[data-slot=field-error]",
      }),
    ).toBeInTheDocument();

    await fillMove(/Entered the transfer portal/);
    await next();
    await waitFor(() => expect(heading("The player")).toHaveFocus());
    expect(screen.getByLabelText(/^Position/)).not.toBeRequired();

    await next();
    expect(screen.getByLabelText("First name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      screen.getByText("The player's first name is required.", {
        selector: "[data-slot=field-error]",
      }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("First name"), "Test");
    expect(screen.getByLabelText("First name")).not.toHaveAttribute(
      "aria-invalid",
    );
    expect(
      screen.queryByText("The player's first name is required.", {
        selector: "[data-slot=field-error]",
      }),
    ).toBeNull();
    expect(
      screen.getByText("The player's last name is required.", {
        selector: "[data-slot=field-error]",
      }),
    ).toBeInTheDocument();

    // Skipped optional steps say so on the review.
    await user.type(screen.getByLabelText("Last name"), "Player");
    await next();
    await pick(/Current school/, "Nevada", /University of Nevada, Reno/);
    await next();
    await next();
    await fillYou();
    await next();
    expect(
      within(screen.getByRole("region", { name: "Proof" })).getByText(
        "Nothing added.",
      ),
    ).toBeInTheDocument();
  });

  it("checks typed details before moving on", async () => {
    render(<SubmitForm />);
    await fillMove(/Entered the transfer portal/);
    await next();
    await fillPlayer();
    await user.type(screen.getByLabelText(/^Weight/), "40");
    await user.type(
      screen.getByLabelText(/^ESPN profile link/),
      "https://example.test/me",
    );
    await next();
    expect(screen.getByText("Use pounds, from 80 to 500.")).toBeInTheDocument();
    expect(
      screen.getByText(/Paste the player's ESPN profile link/),
    ).toBeInTheDocument();
  });

  it("takes every detail, checks it over, and maps the editors' answer back", async () => {
    let finish: (state: unknown) => void = () => {};
    mockSubmit.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<SubmitForm />);

    await fillMove(/Committed to a new school/);
    // The date can be picked, and cleared again.
    await user.click(
      screen.getByRole("button", { name: "Date they committed" }),
    );
    // Days after today can't be picked; the 1st of the month always can.
    await user.click(
      (await screen.findAllByRole("gridcell", { name: /\b1, \d{4}$/ }))[0]!,
    );
    expect(
      screen.getByRole("button", { name: "Date they committed" }),
    ).not.toHaveTextContent("Pick a date");
    await user.click(
      await screen.findByRole("button", { name: "Clear date they committed" }),
    );
    expect(
      screen.queryByRole("button", { name: "Clear date they committed" }),
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Date they committed" }),
    );
    await user.click(
      (await screen.findAllByRole("gridcell", { name: /\b1, \d{4}$/ }))[0]!,
    );
    await next();

    await fillPlayer();
    await user.type(screen.getByLabelText(/^Suffix/), "Jr.");
    await choose(/^Position/, "Quarterback (QB)");
    await choose(/^Class/, "Redshirt Sophomore");
    await choose(/^Eligibility left/, "1 year");
    await user.click(
      screen.getByRole("checkbox", { name: "Graduate transfer" }),
    );
    await choose(/^Height/, "6′ 2″");
    await user.type(screen.getByLabelText(/^Weight/), "215");
    await user.type(screen.getByLabelText(/^Jersey number/), "7");
    await user.type(
      screen.getByLabelText(/^ESPN profile link/),
      "https://www.espn.com/college-football/player/_/id/4567/test-player",
    );
    // Back and forth keeps what was typed.
    await next();
    await user.click(screen.getByRole("button", { name: /Back/ }));
    expect(screen.getByLabelText("First name")).toHaveValue("Test");
    await next();

    await pick(/Current school/, "Nevada", /University of Nevada, Reno/);
    await pick(/New school/, "Zzyzx Tech", /Not listed\? Use .Zzyzx Tech./);
    expect(
      screen.getByText("Not on our list yet. An editor will check it."),
    ).toBeInTheDocument();
    // A picked high school fills a blank hometown.
    await pick(/High school/, "Bishop", /Bishop Gorman/);
    expect(screen.getByLabelText(/^Hometown/)).toHaveValue("Las Vegas");
    expect(screen.getByLabelText(/^State/)).toHaveValue("NV");
    await user.type(screen.getByLabelText(/^HS class/), "2023");
    await next();

    await user.type(
      screen.getByLabelText(/^Link/),
      "https://x.com/test/status/1",
    );
    await user.type(
      screen.getByLabelText(/^Highlight film/),
      "https://www.youtube.com/watch?v=abc123",
    );
    await user.type(screen.getByLabelText(/^Anything else/), "Signed today.");
    await next();
    await fillYou();
    await next();

    expect(heading("Review")).toBeInTheDocument();
    // Dates read as dates.
    expect(screen.getByText(/^[A-Z][a-z]{2} 1, \d{4}$/)).toBeInTheDocument();
    for (const text of [
      "Committed to a new school",
      "Test Player Jr.",
      "Quarterback",
      "Redshirt Sophomore",
      "1 year",
      "6′ 2″",
      "215 lb",
      "#7",
      "Zzyzx Tech",
      "Las Vegas, NV",
      "A coach",
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    // Edit jumps back; the stepper returns to any step already reached.
    await user.click(screen.getByRole("button", { name: "Edit the player" }));
    expect(heading("The player")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^6\s*Review/ }));

    await user.click(
      await screen.findByRole("button", { name: "Send to the editors" }),
    );
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        move: "committed",
        position: "QB",
        classYear: "RS-SO",
        isGradTransfer: true,
        heightIn: "74",
        currentSchoolId: "school-unr",
        destinationSchoolId: "",
        destinationSchool: "Zzyzx Tech",
        highSchoolId: "3",
        website: "",
      }),
    );
    finish({
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: { submitterEmail: "Enter a valid email address." },
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Please fix the highlighted fields.");
    // It goes to the step with the problem.
    expect(heading("About you")).toBeInTheDocument();
    expect(screen.getByLabelText("Your email")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      screen.getByText("Enter a valid email address."),
    ).toBeInTheDocument();

    mockSubmit.mockResolvedValueOnce({
      status: "sent",
      message: "Thanks. An editor will review this.",
    });
    await next();
    await user.click(
      await screen.findByRole("button", { name: "Send to the editors" }),
    );
    const status = await screen.findByText(
      "Thanks. An editor will review this.",
    );
    expect(status).toHaveAttribute("role", "status");
    await waitFor(() => expect(status).toHaveFocus());
    expect(screen.queryByRole("button", { name: /Send/ })).toBeNull();
  });

  it("needs a note for 'something else', and keeps a typed high school as text", async () => {
    mockSubmit.mockResolvedValue({
      status: "error",
      message: "Too many submissions. Try again later.",
    });
    render(<SubmitForm />);
    await fillMove(/Something else/, "Men's Basketball");
    await next();
    await fillPlayer();
    await next();
    await next();
    const current = screen.getByRole("button", { name: /Current school/ });
    expect(current).toHaveAttribute("aria-invalid", "true");
    expect(current).toHaveAccessibleDescription(
      "The player's current school is required.",
    );
    await pick(/Current school/, "Carroll", /Carroll College/);
    expect(
      screen.getByRole("button", { name: /New school \(optional\)/ }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Hometown/), "Helena");
    await pick(/High school/, "Helena High", /Not listed\? Use .Helena High./);
    // A typed school leaves the hometown alone.
    expect(screen.getByLabelText(/^Hometown/)).toHaveValue("Helena");
    expect(screen.getByLabelText(/^State/)).toHaveValue("");
    await pick(/High school/, "Some", /Somewhere Prep/);
    await next();

    expect(screen.getByLabelText("Anything else")).toBeInTheDocument();
    await next();
    expect(screen.getByText("Tell us what happened.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Anything else"), "Took a visit.");
    await next();
    await next();
    expect(screen.getByText("Tell us who you are.")).toBeInTheDocument();
    expect(screen.getByText("Your name is required.")).toBeInTheDocument();
    await fillYou();
    await next();
    expect(screen.queryByText("Position")).toBeNull();

    // A gap made after reaching the end sends them back to it.
    await user.click(screen.getByRole("button", { name: "Edit the player" }));
    await user.clear(screen.getByLabelText("First name"));
    await user.click(screen.getByRole("button", { name: /^6\s*Review/ }));
    await user.click(
      await screen.findByRole("button", { name: "Send to the editors" }),
    );
    expect(heading("The player")).toBeInTheDocument();
    expect(mockSubmit).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("First name"), "Test");
    await user.click(screen.getByRole("button", { name: /^6\s*Review/ }));

    // An answer without field errors stays on the review.
    await user.click(
      await screen.findByRole("button", { name: "Send to the editors" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many submissions. Try again later.",
    );
    expect(heading("Review")).toBeInTheDocument();
  });

  it("drops answers that no longer fit an earlier choice", async () => {
    render(<SubmitForm />);
    await fillMove(/Committed to a new school/);
    await next();
    await fillPlayer();
    await choose(/^Position/, "Quarterback (QB)");
    await next();
    await pick(/Current school/, "Nevada", /University of Nevada, Reno/);
    await pick(/New school/, "Carroll", /Carroll College/);
    // A picked school can be cleared again.
    await pick(/High school/, "Bishop", /Bishop Gorman/);
    await user.click(screen.getByRole("button", { name: /High school/ }));
    await user.click(await screen.findByRole("option", { name: "None" }));
    expect(
      screen.getByRole("button", {
        name: /High school.*Search for a high school/,
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /New school/ }));
    await user.click(await screen.findByRole("option", { name: "None" }));
    await pick(/New school/, "Carroll", /Carroll College/);

    // Another sport has other positions; an entry has no new school.
    await user.click(screen.getByRole("button", { name: /^The move/ }));
    await fillMove(/Entered the transfer portal/, "Men's Basketball");
    await next();
    expect(
      screen.getByRole("combobox", { name: /^Position/ }),
    ).toHaveTextContent("Pick a position");
    await next();
    expect(screen.queryByRole("button", { name: /New school/ })).toBeNull();
    await next();
    expect(
      screen.getByText(/Please don't include an NCAA ID/),
    ).toBeInTheDocument();
    // The honeypot is out of reach for people and assistive tech.
    const trap = document.querySelector('input[name="website"]')!;
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap.closest("[aria-hidden]")).not.toBeNull();
  });
});

describe("report a move page", () => {
  it("is a real 404 while the portal is hidden", () => {
    mockPublic.mockReturnValue(false);
    expect(() => SubmitPortalMovePage()).toThrow("NEXT_NOT_FOUND");
  });

  it("explains that an editor reviews everything", () => {
    mockPublic.mockReturnValue(true);
    render(SubmitPortalMovePage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Report a move" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/An editor checks every submission/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "transferportal@redshirtsports.com" }),
    ).toHaveAttribute("href", "mailto:transferportal@redshirtsports.com");
    expect(metadata).toMatchObject({
      title: "Report a Transfer Portal Move",
      alternates: { canonical: "/transfer-portal/submit" },
      robots: { index: false, follow: false },
    });
  });
});
