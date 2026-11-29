"use client";

import { formatWeekSegment } from "@redshirt-sports/clients/espn";
import type {
  RankingHistoryPoint,
  RankingHistoryPoll,
} from "@redshirt-sports/db/utils/school-ranking-history";
import { rankingHistoryPointToChartValue } from "@redshirt-sports/db/utils/school-ranking-history";
import { Badge } from "@redshirt-sports/ui/components/badge";
import Link from "next/link";

import { LazyPollRankSparkline } from "@/components/teams/lazy-team-charts";
import type { PollRankRow } from "@/components/teams/team-charts";

function toChartRows(points: RankingHistoryPoint[]): PollRankRow[] {
  return points.map((point) => ({
    label: point.label,
    rankValue: rankingHistoryPointToChartValue(point),
    displayRank:
      point.status === "ranked"
        ? `#${point.rank}`
        : point.status === "rv"
          ? "RV"
          : "NR",
  }));
}

function latestRankLabel(points: RankingHistoryPoint[]): string {
  const latest = [...points]
    .reverse()
    .find((point) => point.status === "ranked" || point.status === "rv");
  if (!latest) {
    return "NR";
  }
  return latest.status === "ranked" ? `#${latest.rank}` : "RV";
}

export function TeamPollRankInline({
  poll,
  teamName,
}: {
  poll: RankingHistoryPoll;
  teamName: string;
}) {
  const year = poll.years[0];
  const series = year != null ? (poll.seriesByYear[year] ?? []) : [];
  const chartData = toChartRows(series);
  const latest = latestRankLabel(series);
  const rankingsHref =
    year != null
      ? `/college/${poll.sportSlug}/rankings/${poll.pollSlug}/${year}/${formatWeekSegment(
          series.at(-1)?.legacyWeek ?? 1,
        )}`
      : `/college/${poll.sportSlug}/rankings/${poll.pollSlug}`;

  return (
    <div className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)] sm:items-center">
      <div className="text-center sm:text-left">
        <div className="kicker text-muted-foreground">
          {poll.pollName} · {year ?? "—"}
        </div>
        <div className="font-display text-4xl font-extrabold tabular-nums leading-none">
          {latest}
        </div>
        <Badge variant="secondary" className="mt-2">
          {teamName}
        </Badge>
        <Link
          href={rankingsHref}
          prefetch={false}
          className="mt-3 block text-sm font-bold tracking-wide text-destructive uppercase hover:underline"
        >
          View poll
        </Link>
      </div>
      {chartData.length > 0 ? (
        <LazyPollRankSparkline data={chartData} />
      ) : (
        <p className="text-sm text-muted-foreground">
          No ranking history published yet.
        </p>
      )}
    </div>
  );
}
