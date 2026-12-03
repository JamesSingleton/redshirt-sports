import { render, screen, within } from "@testing-library/react";

import { SearchEntitySections } from "@/components/search/search-entity-sections";
import { entities, team } from "../../lib/search/fixtures";

vi.mock("@/components/sanity-image", () => ({
  __esModule: true,
  default: () => <span data-testid="image" />,
}));

describe("SearchEntitySections", () => {
  it("shows each kind under its own heading, numbered for analytics", () => {
    render(<SearchEntitySections entities={entities} />);

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual(["Go to", "Teams", "Players", "Writers"]);
    const links = screen.getAllByRole("link");
    expect(
      links.map((link) => [
        link.getAttribute("href"),
        link.dataset.searchType,
        link.dataset.searchPosition,
      ]),
    ).toEqual([
      ["/college/football/playoffs/fcs", "shortcut", "1"],
      ["/college/teams/delaware-blue-hens", "team", "2"],
      ["/players/darnell-okafor-100007", "player", "3"],
      ["/people/james-singleton", "person", "4"],
    ]);
    expect(screen.getByText("Blue Hens · CUSA")).toBeInTheDocument();
    expect(screen.getByText("QB · Football")).toBeInTheDocument();
    expect(screen.getByText("Pick every game")).toBeInTheDocument();
  });

  it("renders only the kinds that matched, tolerating missing details", () => {
    render(
      <SearchEntitySections
        entities={{
          shortcuts: [
            { _id: "s", title: "Login", description: null, path: "/sign-in" },
          ],
          teams: [
            team({
              shortName: null,
              nickname: null,
              conference: {
                name: "Big Sky",
                shortName: null as unknown as string,
              },
            }),
          ],
          players: [],
          people: [{ ...entities.people[0]!, image: null as never }],
        }}
      />,
    );

    expect(screen.queryByText("Players")).not.toBeInTheDocument();
    const teams = screen.getByRole("heading", { name: "Teams" }).parentElement!;
    expect(
      within(teams).getByText("University of Delaware"),
    ).toBeInTheDocument();
    expect(within(teams).getByText("Big Sky")).toBeInTheDocument();
    expect(screen.getAllByTestId("image")).toHaveLength(1);
  });

  it("can show players alone", () => {
    render(
      <SearchEntitySections
        entities={{ ...entities, shortcuts: [], teams: [], people: [] }}
      />,
    );

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual(["Players"]);
  });
});
