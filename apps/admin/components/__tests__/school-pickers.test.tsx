import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFindSchools, mockFindHighSchools } = vi.hoisted(() => ({
  mockFindSchools: vi.fn(),
  mockFindHighSchools: vi.fn(),
}));

vi.mock("@/actions/portal", () => ({
  findPortalSchools: mockFindSchools,
  findHighSchools: mockFindHighSchools,
}));

import {
  EMPTY_SCHOOL,
  SchoolPicker,
  type SchoolValue,
} from "@/components/portal/fields";
import {
  BioFields,
  type BioValue,
  EMPTY_BIO,
} from "@/components/portal/new-player-form";

function College({ onChange }: { onChange: (value: SchoolValue) => void }) {
  const [value, setValue] = useState(EMPTY_SCHOOL);
  return (
    <SchoolPicker
      label="Leaving"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

function Bio({
  initial,
  onChange,
}: {
  initial: BioValue;
  onChange: (value: BioValue) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <BioFields
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

async function search(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  text: string,
) {
  await user.click(
    screen.getByRole("button", { name: new RegExp(`^${name}`) }),
  );
  await user.type(await screen.findByPlaceholderText(/^Search/), text);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SchoolPicker", () => {
  it("picks one of our schools, with its logo", async () => {
    mockFindSchools.mockResolvedValue([
      {
        id: "school-vmi",
        name: "Virginia Military Institute",
        shortName: "VMI",
        abbreviation: "VMI",
        logoUrl: "https://cdn.sanity.io/vmi.png",
      },
    ]);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<College onChange={onChange} />);
    await search(user, "Leaving", "vmi");
    const option = await screen.findByRole("option", {
      name: /Virginia Military Institute/,
    });
    expect(option.querySelector("img")).toHaveAttribute(
      "src",
      "https://cdn.sanity.io/vmi.png",
    );
    await user.click(option);
    expect(onChange).toHaveBeenLastCalledWith({
      schoolId: "school-vmi",
      schoolName: null,
      label: "Virginia Military Institute",
    });
    expect(screen.getByRole("button", { name: /^Leaving/ })).toHaveTextContent(
      "Virginia Military Institute",
    );
  });

  it("offers a typed name last, for a school we don't have", async () => {
    mockFindSchools.mockResolvedValue([
      {
        id: "school-carroll",
        name: "Carroll",
        shortName: null,
        abbreviation: null,
        logoUrl: null,
      },
    ]);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<College onChange={onChange} />);
    await search(user, "Leaving", "Carroll College");
    await screen.findByRole("option", { name: /^Carroll$/ });
    const options = screen.getAllByRole("option");
    expect(options.at(-1)).toHaveTextContent(
      "Use “Carroll College” (not in our schools)",
    );
    await user.click(options.at(-1)!);
    expect(onChange).toHaveBeenLastCalledWith({
      schoolId: null,
      schoolName: "Carroll College",
      label: "Carroll College",
    });
    expect(await screen.findByText(/Not in our schools/)).toBeInTheDocument();
  });
});

describe("HighSchoolPicker in the bio", () => {
  const benedictine = {
    id: 7,
    name: "Benedictine College Prep",
    city: "Richmond",
    state: "VA",
    players: 1,
  };

  it("fills a blank hometown from the picked school", async () => {
    mockFindHighSchools.mockResolvedValue([benedictine]);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Bio initial={EMPTY_BIO} onChange={onChange} />);
    await search(user, "High school", "bened");
    const option = await screen.findByRole("option", {
      name: /Benedictine College Prep/,
    });
    expect(option).toHaveTextContent("Richmond, VA · 1 player");
    await user.click(option);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        highSchoolId: 7,
        highSchoolName: "Benedictine College Prep",
        hometownCity: "Richmond",
        hometownState: "VA",
      }),
    );
  });

  it("keeps a hometown that's already set", async () => {
    mockFindHighSchools.mockResolvedValue([benedictine]);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Bio
        initial={{
          ...EMPTY_BIO,
          hometownCity: "Glen Allen",
          hometownState: "",
        }}
        onChange={onChange}
      />,
    );
    await search(user, "High school", "bened");
    await user.click(
      await screen.findByRole("option", { name: /Benedictine College Prep/ }),
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hometownCity: "Glen Allen",
        hometownState: "VA",
      }),
    );
  });

  it("adds a new school in the player's hometown", async () => {
    mockFindHighSchools.mockResolvedValue([]);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Bio
        initial={{ ...EMPTY_BIO, hometownCity: "Omaha", hometownState: "NE" }}
        onChange={onChange}
      />,
    );
    await search(user, "High school", "Creighton Prep");
    await waitFor(() => expect(mockFindHighSchools).toHaveBeenCalled());
    await user.click(
      await screen.findByRole("option", {
        name: "Add “Creighton Prep” (Omaha, NE)",
      }),
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        highSchoolId: null,
        highSchoolName: "Creighton Prep",
      }),
    );
    expect(
      screen.getByText(
        /added to the high schools list when you save, in Omaha, NE/,
      ),
    ).toBeInTheDocument();
  });
});
