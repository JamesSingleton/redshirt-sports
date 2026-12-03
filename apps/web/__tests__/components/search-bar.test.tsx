import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SearchBar } from "@/components/search-bar";
import type { SuggestionGroup } from "@/lib/search/suggestions";

const { mockPush, mockCapture } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockCapture: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@redshirt-sports/analytics", () => ({
  analytics: { capture: mockCapture },
}));

const groups: SuggestionGroup[] = [
  {
    type: "team",
    title: "Teams",
    items: [
      {
        id: "school-etsu",
        type: "team",
        label: "East Tennessee State",
        detail: "Buccaneers · Southern",
        href: "/college/teams/east-tennessee-state-buccaneers",
      },
    ],
  },
  {
    type: "article",
    title: "Stories",
    items: [
      {
        id: "post-1",
        type: "article",
        label: "ETSU at Mercer",
        detail: null,
        href: "/etsu-at-mercer",
      },
    ],
  },
];

const mockFetch = vi.fn();

function respond(body: unknown, ok = true) {
  mockFetch.mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
  });
}

function field() {
  return screen.getByRole("combobox", { name: "Search Redshirt Sports" });
}

describe("SearchBar", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    mockPush.mockReset();
    mockFetch.mockReset();
    mockCapture.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("suggests grouped teams and stories from the search API", async () => {
    respond({ groups });
    const user = userEvent.setup();
    render(<SearchBar placeholder="Find" />);

    await user.type(field(), "etsu");

    const list = await screen.findByRole("listbox");
    expect(await within(list).findByText("Teams")).toBeInTheDocument();
    expect(within(list).getByText("Stories")).toBeInTheDocument();
    expect(
      within(list).getByRole("option", { name: /East Tennessee State/ }),
    ).toHaveAttribute("href", "/college/teams/east-tennessee-state-buccaneers");
    expect(within(list).getByText("Buccaneers · Southern")).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/search?q=etsu",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(
      screen.getByRole("link", { name: /See all results for “etsu”/ }),
    ).toHaveAttribute("href", "/search?q=etsu");
  });

  it("records which suggestion was opened, counting across groups", async () => {
    respond({ groups });
    const user = userEvent.setup();
    render(<SearchBar />);

    await user.type(field(), "etsu");
    const list = await screen.findByRole("listbox");
    await user.click(await within(list).findByText("ETSU at Mercer"));

    expect(mockCapture).toHaveBeenCalledWith("search_result_clicked", {
      search_query: "etsu",
      result_type: "article",
      position: 2,
      href: "/etsu-at-mercer",
      source: "header",
    });
  });

  it("searches for the text when Enter is pressed with nothing highlighted", async () => {
    respond({ groups: [] });
    const user = userEvent.setup();
    render(<SearchBar />);

    await user.type(field(), "  bowl games {Enter}");

    expect(mockPush).toHaveBeenCalledWith("/search?q=bowl%20games");
    expect(mockCapture).toHaveBeenCalledWith(
      "search_performed",
      expect.objectContaining({ search_query: "bowl games", source: "header" }),
    );
  });

  it("does nothing for an empty search or punctuation alone", async () => {
    const user = userEvent.setup();
    render(<SearchBar />);

    await user.type(field(), "   {Enter}");
    expect(mockPush).not.toHaveBeenCalled();

    await user.type(field(), "-");
    expect(await screen.findByText(/Nothing found/)).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("says when nothing matches, including when the request fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<SearchBar />);

    respond({});
    await user.type(field(), "zz");
    expect(
      await screen.findByText("Nothing found for “zz”"),
    ).toBeInTheDocument();

    respond({}, false);
    await user.type(field(), "q");
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith("Search error:", expect.any(Error)),
    );
    expect(
      await screen.findByText("Nothing found for “zzq”"),
    ).toBeInTheDocument();
    error.mockRestore();
  });

  it("starts over after a suggestion is chosen", async () => {
    respond({ groups });
    const user = userEvent.setup();
    render(<SearchBar />);

    await user.type(field(), "etsu");
    const list = await screen.findByRole("listbox");
    await user.click(await within(list).findByText("East Tennessee State"));

    await waitFor(() => expect(field()).toHaveValue(""));
  });

  it("drops a request that newer typing replaced, quietly", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch.mockImplementationOnce(
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          ),
        ),
    );
    const user = userEvent.setup();
    render(<SearchBar />);

    await user.type(field(), "et");
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    respond({ groups });
    await user.type(field(), "su");

    expect(
      await screen.findByRole("option", { name: /East Tennessee State/ }),
    ).toBeInTheDocument();
    expect(mockFetch).toHaveBeenLastCalledWith(
      "/api/search?q=etsu",
      expect.anything(),
    );
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
