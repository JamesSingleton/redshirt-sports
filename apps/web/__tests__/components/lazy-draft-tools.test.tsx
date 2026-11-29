import { render, screen } from "@testing-library/react";

import {
  LazyDisableDraftMode,
  LazyVisualEditing,
} from "@/components/lazy-draft-tools";

vi.mock("next-sanity/visual-editing/client-component", () => ({
  VisualEditing: ({
    onPerspectiveChange,
  }: {
    onPerspectiveChange: unknown;
  }) => (
    <div data-testid="sanity-visual-editing">{typeof onPerspectiveChange}</div>
  ),
}));

vi.mock("@/components/disable-draft-mode", () => ({
  DisableDraftMode: () => (
    <a href="/api/draft-mode/disable" data-testid="disable-draft">
      Disable Draft Mode
    </a>
  ),
}));

describe("lazy draft tools", () => {
  it("loads Sanity's client component on demand and passes props through", async () => {
    render(<LazyVisualEditing onPerspectiveChange={vi.fn()} />);

    expect(
      await screen.findByTestId("sanity-visual-editing", undefined, {
        timeout: 5000,
      }),
    ).toHaveTextContent("function");
  });

  it("loads the disable-draft-mode button on demand", async () => {
    render(<LazyDisableDraftMode />);

    expect(
      await screen.findByTestId("disable-draft", undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});
