import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  enter: vi.fn(),
  drop: vi.fn(),
  findSchools: vi.fn(),
  refresh: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/actions/portal", () => ({
  enterStagedPlayers: mocks.enter,
  dropStagedPlayer: mocks.drop,
  findPortalSchools: mocks.findSchools,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@redshirt-sports/ui/components/toast", () => ({
  toast: { success: mocks.success, error: mocks.error },
}));

import type { StagedPortal } from "@/actions/portal";
import { StagedList } from "@/components/portal/staged-list";

type Staged = StagedPortal["staged"][number];

const staged = (
  recruitmentId: number,
  overrides: Partial<Staged> = {},
): Staged => ({
  recruitmentId,
  cycleYear: 2027,
  announcedAt: new Date("2026-11-30T18:00:00Z"),
  classAtEntry: "JR",
  isGradTransfer: false,
  originName: "Montana",
  playerId: recruitmentId + 100,
  firstName: "Test",
  lastName: `Player${recruitmentId}`,
  suffix: null,
  sportId: "s-fb",
  sportSlug: "football",
  position: "QB",
  sourceUrl: null,
  ...overrides,
});

const rows = [
  staged(1, { firstName: "Avery", originName: "Montana" }),
  staged(2, { firstName: "Blake", originName: "Idaho", position: "WR" }),
  staged(3, { firstName: "Casey", originName: "Weber State" }),
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enter.mockResolvedValue({
    ok: true,
    message: "Entered 2 players.",
    entered: [1, 2],
  });
});

describe("StagedList", () => {
  it("filters as you type, by name or school", async () => {
    const user = userEvent.setup();
    render(<StagedList staged={rows} />);
    expect(screen.getByText("3 staged")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Search staged players"), "idaho");
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    expect(screen.getByText("Blake Player2")).toBeInTheDocument();
    expect(screen.queryByText("Avery Player1")).not.toBeInTheDocument();
  });

  it("marks the ticked players entered, each with their own post", async () => {
    const user = userEvent.setup();
    render(<StagedList staged={rows} />);

    await user.click(screen.getByLabelText("Select Avery Player1"));
    await user.click(screen.getByLabelText("Select Blake Player2"));
    await user.type(
      screen.getByLabelText("Blake Player2's post"),
      "https://example.test/im-in",
    );
    await user.click(screen.getByRole("button", { name: "Mark 2 entered" }));

    await waitFor(() => expect(mocks.enter).toHaveBeenCalledTimes(1));
    expect(mocks.enter.mock.calls[0]![0]).toMatchObject({
      entries: [
        { recruitmentId: 1 },
        {
          recruitmentId: 2,
          sourceType: "social",
          sourceUrl: "https://example.test/im-in",
        },
      ],
      push: false,
    });
    expect(mocks.success).toHaveBeenCalledWith("Entered 2 players.");
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("enters one player from their row, pushing when asked", async () => {
    const user = userEvent.setup();
    render(<StagedList staged={rows} />);

    await user.click(screen.getByLabelText("Push to site right after"));
    const [, , third] = screen.getAllByRole("button", { name: "Entered" });
    await user.click(third!);

    await waitFor(() => expect(mocks.enter).toHaveBeenCalledTimes(1));
    expect(mocks.enter.mock.calls[0]![0]).toMatchObject({
      entries: [{ recruitmentId: 3 }],
      push: true,
    });
  });

  it("says what to do when nobody is staged", () => {
    render(<StagedList staged={[]} />);
    expect(screen.getByText(/Nobody is staged/)).toBeInTheDocument();
  });
});
