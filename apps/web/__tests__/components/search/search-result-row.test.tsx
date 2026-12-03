import { render, screen } from "@testing-library/react";

import { SearchResultRow } from "@/components/search/search-result-row";

vi.mock("@/components/sanity-image", () => ({
  __esModule: true,
  default: () => <span data-testid="image" />,
}));

function renderRow(result: Parameters<typeof SearchResultRow>[0]["result"]) {
  render(
    <ol>
      <SearchResultRow result={result} position={3} />
    </ol>,
  );
}

describe("SearchResultRow", () => {
  it("shows sport, format, headline, gist, byline and date", () => {
    renderRow({
      _id: "1",
      title: "VMI at Navy",
      excerpt: "Keydets head to Annapolis.",
      publishedAt: "2025-08-29T16:33:34.654Z",
      storyType: "game-preview",
      slug: "vmi-at-navy",
      authors: [{ name: "Writer" }],
      sportTitle: "Football",
    });

    expect(screen.getByText("Football · Game Preview")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "VMI at Navy" });
    expect(link).toHaveAttribute("href", "/vmi-at-navy");
    expect(link).toHaveAttribute("data-search-position", "3");
    expect(screen.getByText("Keydets head to Annapolis.")).toBeInTheDocument();
    expect(screen.getByText(/Writer ·/)).toBeInTheDocument();
    expect(screen.getByRole("time")).toBeInTheDocument();
  });

  it("leaves out what a story doesn't have", () => {
    renderRow({ _id: "2", title: "Bare", slug: "bare" });

    expect(screen.getByRole("link", { name: "Bare" })).toBeInTheDocument();
    expect(screen.queryByRole("time")).not.toBeInTheDocument();
    expect(screen.queryByRole("paragraph")).not.toBeInTheDocument();
  });
});
