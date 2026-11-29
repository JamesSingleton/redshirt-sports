import { RANKING_HISTORY_RV_CHART_VALUE } from "@redshirt-sports/db/utils/school-ranking-history";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

import {
  LazyPollRankSparkline,
  LazyRatingsTrendChart,
} from "@/components/teams/lazy-team-charts";
import { PollRankSparkline } from "@/components/teams/team-charts";

vi.mock("recharts", () => ({
  CartesianGrid: () => null,
  LineChart: ({ children }: { children: ReactNode }) => (
    <div data-testid="chart">{children}</div>
  ),
  Line: ({ dataKey }: { dataKey: string }) => (
    <div data-testid="line">{dataKey}</div>
  ),
  XAxis: ({ tickFormatter }: { tickFormatter?: (label: string) => string }) => (
    <div data-testid="x-tick">{tickFormatter?.("Week 3")}</div>
  ),
  YAxis: ({ tickFormatter }: { tickFormatter?: (value: number) => string }) => (
    <div data-testid="y-ticks">
      {tickFormatter
        ? [1, RANKING_HISTORY_RV_CHART_VALUE].map(tickFormatter).join(",")
        : null}
    </div>
  ),
}));

vi.mock("@redshirt-sports/ui/components/chart", () => ({
  ChartContainer: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  ChartLegend: () => null,
  ChartLegendContent: () => null,
  ChartTooltip: ({ content }: { content: ReactNode }) => <div>{content}</div>,
  ChartTooltipContent: ({
    labelFormatter,
    formatter,
  }: {
    labelFormatter?: (
      label: unknown,
      payload: { payload: { label: string } }[] | undefined,
    ) => string;
    formatter: (
      value: unknown,
      name: unknown,
      item: { payload: { displayRank: string } },
    ) => string;
  }) => (
    <div data-testid="tooltip">
      {labelFormatter?.(null, [{ payload: { label: "Week 4" } }])}|
      {labelFormatter?.(null, undefined)}|
      {/* "sorRank" is a series the ratings chart knows; the poll chart ignores the name. */}
      {formatter(3, "sorRank", { payload: { displayRank: "#3" } })}
    </div>
  ),
}));

const rows = [
  { label: "Week 3", rankValue: 4, displayRank: "#4" },
  { label: "Week 4", rankValue: 3, displayRank: "#3" },
];

describe("PollRankSparkline", () => {
  it("labels the RV row and shows the week and rank on hover", () => {
    render(<PollRankSparkline data={rows} />);

    expect(screen.getByTestId("y-ticks")).toHaveTextContent("1,RV");
    expect(screen.getByTestId("tooltip")).toHaveTextContent("Week 4||#3");
    expect(screen.getByTestId("line")).toHaveTextContent("rankValue");
  });
});

describe("lazy team charts", () => {
  it("hold each chart's box while the chart chunk loads", async () => {
    const { container } = render(
      <>
        <LazyPollRankSparkline data={rows} />
        <LazyRatingsTrendChart
          weeks={[
            { label: "Week 1", sorRank: 9, powerRank: 7 },
            { label: "Week 2", sorRank: 5, powerRank: 7 },
          ]}
          teamCount={128}
        />
      </>,
    );

    // Same heights as the charts, so nothing moves when they arrive.
    expect(container.querySelector(".h-28[aria-hidden]")).not.toBeNull();
    expect(container.querySelector(".h-40[aria-hidden]")).not.toBeNull();

    // The dynamic import can take over a second when the whole suite runs.
    expect(
      await screen.findAllByTestId("chart", undefined, { timeout: 5000 }),
    ).toHaveLength(2);
  });
});
