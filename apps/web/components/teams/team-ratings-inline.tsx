"use client";

import type { TeamRatingsHistory } from "@redshirt-sports/db/ratings";
import Link from "next/link";

import { LazyRatingsTrendChart } from "@/components/teams/lazy-team-charts";
import {
  formatPoints,
  formatScore,
  formatSor,
  ratingsPaths,
} from "@/lib/ratings/format";

function rank(value: number | null) {
  return value == null ? "—" : `#${value}`;
}

/** Current SOR, Power and SOS with a week-by-week rank trend, for the team page. */
export function TeamRatingsInline({
  ratings,
  teamSlug,
}: {
  ratings: TeamRatingsHistory;
  teamSlug: string | null;
}) {
  const { pool, year, teamCount, weeks } = ratings;
  const latest = weeks.at(-1);
  if (!latest) return null;
  const paths = ratingsPaths(pool.sportSlug, pool.slug);
  const stats = [
    { label: "SOR", rank: latest.sorRank, value: formatSor(latest.sor) },
    {
      label: "Power",
      rank: latest.powerRank,
      value: `${formatPoints(latest.power)} pts`,
    },
    { label: "SOS", rank: latest.sosRank, value: formatScore(latest.sos) },
  ];

  return (
    <div className="grid gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="kicker text-muted-foreground">
          {pool.name} computer ratings · {year} {latest.label}
        </div>
        <div className="flex gap-4">
          {teamSlug ? (
            <Link
              href={`${paths.teamSheets(year, latest.segment)}#${teamSlug}`}
              prefetch={false}
              className="text-sm font-bold tracking-wide text-destructive uppercase hover:underline"
            >
              Team sheet
            </Link>
          ) : null}
          <Link
            href={paths.latest}
            prefetch={false}
            className="text-sm font-bold tracking-wide text-muted-foreground uppercase hover:underline"
          >
            All ratings
          </Link>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg bg-muted/50 p-3">
            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {stat.label}
            </dt>
            <dd className="font-display text-3xl font-extrabold tabular-nums leading-tight">
              {rank(stat.rank)}
            </dd>
            <dd className="text-xs text-muted-foreground tabular-nums">
              {stat.value} · of {teamCount}
            </dd>
          </div>
        ))}
      </dl>
      {weeks.length > 1 ? (
        <LazyRatingsTrendChart weeks={weeks} teamCount={teamCount} />
      ) : null}
    </div>
  );
}
