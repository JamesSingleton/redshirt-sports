import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SearchAnalytics } from "@/components/search/search-analytics";

const { mockCapture } = vi.hoisted(() => ({ mockCapture: vi.fn() }));

vi.mock("@redshirt-sports/analytics", () => ({
  analytics: { capture: mockCapture },
}));

const context = { query: "vmi", storyType: "", sort: "relevance", page: 1 };

describe("SearchAnalytics", () => {
  beforeEach(() => mockCapture.mockReset());

  it("records the search with its result count", () => {
    render(
      <SearchAnalytics context={context} totalResults={0}>
        <p>results</p>
      </SearchAnalytics>,
    );

    expect(mockCapture).toHaveBeenCalledWith(
      "search_performed",
      expect.objectContaining({
        search_query: "vmi",
        story_type: null,
        total_results: 0,
        zero_results: true,
        source: "results_page",
      }),
    );
  });

  it("records nothing for an empty search", () => {
    render(
      <SearchAnalytics context={{ ...context, query: "" }} totalResults={0}>
        <p>results</p>
      </SearchAnalytics>,
    );

    expect(mockCapture).not.toHaveBeenCalled();
  });

  it("records which result was opened, ignoring other clicks", async () => {
    const user = userEvent.setup();
    render(
      <SearchAnalytics
        context={{ ...context, storyType: "news" }}
        totalResults={4}
      >
        <a href="#vmi" data-search-position="2">
          <span>VMI story</span>
        </a>
        <button type="button">Not a result</button>
      </SearchAnalytics>,
    );
    mockCapture.mockReset();

    await user.click(screen.getByRole("button"));
    expect(mockCapture).not.toHaveBeenCalled();

    await user.click(screen.getByText("VMI story"));
    expect(mockCapture).toHaveBeenCalledWith("search_result_clicked", {
      search_query: "vmi",
      result_type: "article",
      position: 2,
      href: "#vmi",
      source: "results_page",
    });
  });
});
