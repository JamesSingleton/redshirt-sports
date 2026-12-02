import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DatePicker, DateTimePicker } from "../date-time-picker";

describe("DateTimePicker", () => {
  it("shows the day and time of a wall-clock value", () => {
    render(<DateTimePicker value="2026-11-28T14:00" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Date" })).toHaveTextContent(
      "Sat, Nov 28",
    );
    expect(screen.getByLabelText("Time")).toHaveValue("14:00");
  });

  it("keeps the time disabled until a day is picked", () => {
    render(<DateTimePicker value={null} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Date" })).toHaveTextContent(
      "Pick a date",
    );
    expect(screen.getByLabelText("Time")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Clear date" })).toBeNull();
  });

  it("picks a day with the default time, then keeps the chosen time", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DateTimePicker value={null} onChange={onChange} defaultTime="14:00" />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Date" }));
    await userEvent.click(
      screen.getAllByRole("gridcell", { name: /\b15, \d{4}$/ })[0]!,
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-15T14:00$/),
    );

    rerender(<DateTimePicker value="2026-11-28T14:00" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Time"), {
      target: { value: "19:30" },
    });
    expect(onChange).toHaveBeenLastCalledWith("2026-11-28T19:30");
  });

  it("clears the value", async () => {
    const onChange = vi.fn();
    render(<DateTimePicker value="2026-11-28T14:00" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Clear date" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

describe("DateTimePicker without clearing", () => {
  it("hides the clear button", () => {
    render(
      <DateTimePicker
        value="2026-11-28T14:00"
        onChange={() => {}}
        clearable={false}
      />,
    );
    expect(screen.queryByRole("button", { name: "Clear date" })).toBeNull();
  });
});

describe("DatePicker", () => {
  it("shows the picked day and returns a calendar day", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DatePicker value={null} onChange={onChange} label="Posted" />,
    );
    expect(screen.getByRole("button", { name: "Posted" })).toHaveTextContent(
      "Pick a date",
    );
    await userEvent.click(screen.getByRole("button", { name: "Posted" }));
    await userEvent.click(
      screen.getAllByRole("gridcell", { name: /\b15, \d{4}$/ })[0]!,
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-15$/),
    );

    rerender(
      <DatePicker value="2026-11-28" onChange={onChange} label="Posted" />,
    );
    expect(screen.getByRole("button", { name: "Posted" })).toHaveTextContent(
      "Sat, Nov 28",
    );
    await userEvent.click(screen.getByRole("button", { name: "Clear posted" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
