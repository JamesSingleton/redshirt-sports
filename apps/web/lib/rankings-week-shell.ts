import {
  formatWeekSegment,
  type SportParam,
  weekTitle,
} from "@redshirt-sports/clients/espn";
import type { DynamicFetchOptions } from "@redshirt-sports/sanity/live";
import { sportInfoBySlug } from "@redshirt-sports/sanity/queries";
import { notFound } from "next/navigation";

import {
  getCachedLatestFinalRankingsBySportSlug,
  getCachedWeeksThatHaveVotes,
  getCachedYearsThatHaveVotes,
} from "@/lib/rankings-data";
import { buildRankingsTabs, rankingsMethodologyHref } from "@/lib/rankings-nav";
import {
  resolveRankingsWeek,
  resolveRankingsYear,
} from "@/lib/rankings-params";
import { pollDivisionLabel } from "@/lib/rankings-widget-data";
import { sanityFetchPage } from "@/lib/sanity-fetch";
import { sportNavLabel } from "@/lib/sport-nav";

export async function loadRankingsWeekShell({
  sport,
  division,
  year,
  week,
  fetchOptions,
}: {
  sport: string;
  division: string;
  year: string;
  week: string;
  fetchOptions: DynamicFetchOptions;
}) {
  const yearNumber = resolveRankingsYear(year);
  const weekNumber = resolveRankingsWeek(week);
  const weekSegment = formatWeekSegment(weekNumber);
  const titleWeek = weekTitle(weekNumber);
  const sportParam = sport as SportParam;
  const divisionName = pollDivisionLabel(division);
  const rankingsIndexHref = `/college/${sport}/rankings`;
  const methodologyHref = rankingsMethodologyHref();

  const [yearsWithVotes, weeksWithVotes, sportMeta] = await Promise.all([
    getCachedYearsThatHaveVotes({ division, sport: sportParam }),
    getCachedWeeksThatHaveVotes({
      year: yearNumber,
      division,
      sport: sportParam,
    }),
    sanityFetchPage({
      query: sportInfoBySlug,
      params: { slug: sportParam },
      perspective: fetchOptions.perspective,
      stega: fetchOptions.stega,
    }),
  ]);

  // 404 a week the poll never published (e.g. a guessed `/2026/99`) before
  // ballots pages fetch its rankings, which would throw "Rankings not found".
  if (
    !yearsWithVotes.length ||
    !weeksWithVotes.some((entry) => entry.week === weekNumber)
  ) {
    notFound();
  }

  const sportTitle = sportMeta.data?.title as string | undefined;
  const sportLabel = sportNavLabel(sportParam, sportTitle ?? sport);

  const tabs = buildRankingsTabs({
    sport,
    division,
    year,
    weekSegment,
  });

  const weekPath = `/college/${sport}/rankings/${division}/${year}/${weekSegment}`;

  return {
    yearNumber,
    weekNumber,
    weekSegment,
    titleWeek,
    sportParam,
    divisionName,
    sportLabel,
    yearsWithVotes,
    weeksWithVotes,
    tabs,
    weekPath,
    rankingsIndexHref,
    methodologyHref,
    ballotsHref: `${weekPath}/ballots`,
    byVoterHref: `${weekPath}/ballots/by-voter`,
  };
}

export async function loadRankingsDivisionShell({
  sport,
  division,
  fetchOptions,
}: {
  sport: string;
  division: string;
  fetchOptions: DynamicFetchOptions;
}) {
  const sportParam = sport as SportParam;
  const divisions = await getCachedLatestFinalRankingsBySportSlug(sportParam);
  const match =
    divisions.find((entry) => entry.division === division) ?? divisions[0];
  if (!match) {
    notFound();
  }
  const year = String(match.year);
  const weekSegment = formatWeekSegment(match.week);
  return loadRankingsWeekShell({
    sport,
    division,
    year,
    week: weekSegment,
    fetchOptions,
  });
}
