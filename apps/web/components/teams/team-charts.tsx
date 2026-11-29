"use client";

import {
  RANKING_HISTORY_CHART_DOMAIN_MAX,
  RANKING_HISTORY_RV_CHART_VALUE,
} from "@redshirt-sports/db/utils/school-ranking-history";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@redshirt-sports/ui/components/chart";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

/**
 * The team page's recharts charts. Import them through `lazy-team-charts`,
 * never directly: recharts and d3 are about 250KB compressed, and a direct
 * import put them in the JS every team page visitor downloads before the
 * page can hydrate.
 */

export type PollRankRow = {
  label: string;
  rankValue: number | null;
  displayRank: string;
};

const pollChartConfig = {
  rank: { label: "Rank", color: "var(--chart-1)" },
} satisfies ChartConfig;

const POLL_Y_AXIS_TICKS = [
  1,
  5,
  10,
  15,
  20,
  25,
  RANKING_HISTORY_RV_CHART_VALUE,
];

export function PollRankSparkline({ data }: { data: PollRankRow[] }) {
  return (
    <ChartContainer
      config={pollChartConfig}
      className="aspect-auto h-28 w-full min-w-0"
      initialDimension={{ width: 320, height: 112 }}
    >
      <LineChart
        accessibilityLayer
        data={data}
        margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
      >
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={4}
          minTickGap={24}
          hide
        />
        <YAxis
          reversed
          domain={[1, RANKING_HISTORY_CHART_DOMAIN_MAX]}
          ticks={POLL_Y_AXIS_TICKS}
          tickLine={false}
          axisLine={false}
          width={28}
          tickFormatter={(value) =>
            value === RANKING_HISTORY_RV_CHART_VALUE ? "RV" : String(value)
          }
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) =>
                payload?.[0]?.payload?.label ?? ""
              }
              formatter={(_, __, item) => item.payload.displayRank}
            />
          }
        />
        <Line
          type="monotone"
          dataKey="rankValue"
          stroke="var(--color-rank)"
          strokeWidth={2}
          dot={false}
          connectNulls={false}
        />
      </LineChart>
    </ChartContainer>
  );
}

const ratingsChartConfig = {
  sorRank: { label: "SOR rank", color: "var(--chart-1)" },
  powerRank: { label: "Power rank", color: "var(--chart-2)" },
} satisfies ChartConfig;

export type RatingsTrendWeek = {
  label: string;
  sorRank: number | null;
  powerRank: number | null;
};

export function RatingsTrendChart({
  weeks,
  teamCount,
}: {
  weeks: RatingsTrendWeek[];
  teamCount: number;
}) {
  return (
    <ChartContainer
      config={ratingsChartConfig}
      className="aspect-auto h-40 w-full min-w-0"
      initialDimension={{ width: 480, height: 160 }}
    >
      <LineChart
        accessibilityLayer
        data={weeks}
        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
      >
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={4}
          minTickGap={24}
          tickFormatter={(label: string) => label.replace("Week ", "W")}
        />
        <YAxis
          reversed
          interval={0}
          domain={[1, teamCount]}
          ticks={[1, 25, 50, 75, 100, teamCount].filter(
            (tick, index, all) =>
              tick <= teamCount && all.indexOf(tick) === index,
          )}
          tickLine={false}
          axisLine={false}
          width={32}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value, name) =>
                `${ratingsChartConfig[name as keyof typeof ratingsChartConfig].label} #${value}`
              }
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        {(["sorRank", "powerRank"] as const).map((key) => (
          <Line
            key={key}
            type="monotone"
            dataKey={key}
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            dot={false}
            connectNulls
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
