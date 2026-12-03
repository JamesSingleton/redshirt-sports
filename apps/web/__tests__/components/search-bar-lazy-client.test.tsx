import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe("SearchBar's lazily loaded Sanity client", () => {
  it("retries the download on the next search after it fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.resetModules();
    vi.doMock("@redshirt-sports/sanity/client", () => {
      throw new Error("offline");
    });
    const { SearchBar } = await import("@/components/search-bar");
    const user = userEvent.setup();
    render(<SearchBar />);
    const field = screen.getByRole("combobox", { name: "Search articles" });

    await user.hover(field);
    await user.type(field, "a");
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(mockFetch).not.toHaveBeenCalled();

    vi.doMock("@redshirt-sports/sanity/client", () => ({
      client: { fetch: mockFetch.mockResolvedValue([]) },
    }));
    await user.type(field, "b");

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(expect.anything(), { q: "ab" }),
    );
  });
});
