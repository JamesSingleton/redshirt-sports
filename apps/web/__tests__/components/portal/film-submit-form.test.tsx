import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockSubmit } = vi.hoisted(() => ({ mockSubmit: vi.fn() }));

vi.mock("@/actions/submit-player-film", () => ({
  submitPlayerFilm: mockSubmit,
}));

import { FilmSubmitForm } from "@/components/portal/film-submit-form";

describe("suggest film form", () => {
  afterEach(() => vi.clearAllMocks());

  it("labels the film fields and suggests a title with the player's name", () => {
    render(<FilmSubmitForm playerId={100000} playerName="Jalen Brooks" />);
    for (const label of [/^Link/, /^Title/, /^Kind/, /^Posted/, "Your email"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText(/^Posted/)).not.toBeRequired();
    expect(
      screen.getByText(/Jalen Brooks senior season highlights/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Full game" }),
    ).toBeInTheDocument();
  });

  it("shows what to fix, keeping what they typed, then the thanks", async () => {
    mockSubmit.mockResolvedValueOnce({
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: {
        url: "Film must be on Hudl, YouTube, X, Instagram, MaxPreps, or Vimeo.",
      },
      values: { url: "https://example.org/v/1", title: "Senior year" },
    });
    render(<FilmSubmitForm playerId={100000} playerName="Jalen Brooks" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Send to the editors" }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Please fix the highlighted fields.");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByLabelText(/^Link/)).toHaveValue(
      "https://example.org/v/1",
    );
    expect(screen.getByLabelText(/^Link/)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText(/^Title/)).toHaveValue("Senior year");
    // The page's player rides along unseen.
    const sent = mockSubmit.mock.calls[0]![1] as FormData;
    expect(sent.get("playerId")).toBe("100000");

    mockSubmit.mockResolvedValueOnce({
      status: "sent",
      message: "Thanks. An editor will review this.",
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Send to the editors" }),
    );
    const thanks = await screen.findByRole("status");
    expect(thanks).toHaveTextContent("Thanks. An editor will review this.");
    await waitFor(() => expect(thanks).toHaveFocus());
    expect(screen.queryByRole("button")).toBeNull();
  });
});
