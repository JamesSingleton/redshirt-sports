import { formatWeekSegment, weekTitle } from "@redshirt-sports/clients/espn";
import {
  type DynamicFetchOptions,
  getDynamicFetchOptions,
  PUBLISHED_FETCH_OPTIONS,
} from "@redshirt-sports/sanity/live";
import type { Metadata } from "next";

import { LiveAdSlot } from "@/components/live-ad-slot";
import {
  RankingsArchivedWeekNotice,
  RankingsLatestPollLink,
} from "@/components/rankings/rankings-poll-context";
import RankingsTabSkeleton from "@/components/rankings/rankings-tab-skeleton";
import { RankingsWeekPageBody } from "@/components/rankings/rankings-week-page-body";
import { draftAwareParamsPage } from "@/lib/draft-cache";
import { getPageMetadata } from "@/lib/global-seo-settings";
import {
  loadRankingsWeekPageModel,
  pollDivisionLabel,
  requirePublishedPollWeek,
} from "@/lib/rankings/read-model";
import { getCachedLatestPublishedPoll } from "@/lib/rankings-data";
import { sportNavLabel } from "@/lib/sport-nav";

export async function generateMetadata({
  params,
}: {
  params: Promise<{
    sport: string;
    division: string;
    year: string;
    week: string;
  }>;
}): Promise<Metadata> {
  const { division, year, week, sport } = await params;
  const { perspective } = await getDynamicFetchOptions();
  const { weekNumber } = await requirePublishedPollWeek({
    sport,
    division,
    year,
    week,
  });
  const titleWeek = weekTitle(weekNumber);
  const divisionName = pollDivisionLabel(division);
  const sportLabel = sportNavLabel(sport, sport);

  return getPageMetadata(
    {
      title: `${year} ${titleWeek} ${divisionName} ${sportLabel} Top 25 Rankings`,
      description: `Discover the ${year} ${titleWeek} ${divisionName} ${sportLabel} Top 25 rankings presented by Redshirt Sports. See how the voters ranked the top teams.`,
      slug: `/college/${sport}/rankings/${division}/${year}/${week}`,
    },
    perspective,
  );
}

export default function CollegeFootballRankingsPage({
  params,
}: {
  params: Promise<{
    sport: string;
    division: string;
    year: string;
    week: string;
  }>;
}) {
  return draftAwareParamsPage(
    params,
    <RankingsTabSkeleton variant="poll" />,
    (resolved, options) => renderCollegeFootballRankingsPage(resolved, options),
  );
}

async function renderCollegeFootballRankingsPage(
  {
    division,
    year,
    week,
    sport,
  }: {
    sport: string;
    division: string;
    year: string;
    week: string;
  },
  fetchOptions: DynamicFetchOptions = PUBLISHED_FETCH_OPTIONS,
) {
  const [model, latest] = await Promise.all([
    loadRankingsWeekPageModel({ sport, division, year, week }),
    getCachedLatestPublishedPoll({ sport, division }),
  ]);
  const divisionName = pollDivisionLabel(division);
  const isArchivedWeek =
    latest !== null &&
    (String(latest.year) !== year ||
      formatWeekSegment(latest.week) !== model.weekSegment);

  return (
    <RankingsWeekPageBody
      model={model}
      adSlot={
        <LiveAdSlot
          placement="rankings-week-sidebar"
          sportSlugs={[sport]}
          fetchOptions={fetchOptions}
          className="hidden lg:block"
        />
      }
      context={
        isArchivedWeek && latest ? (
          <RankingsArchivedWeekNotice
            sport={sport}
            division={division}
            divisionName={divisionName}
            viewingLabel={`${year} ${model.titleWeek}`}
            latestLabel={`${latest.year} ${weekTitle(latest.week)}`}
          />
        ) : (
          <RankingsLatestPollLink
            sport={sport}
            division={division}
            divisionName={divisionName}
          />
        )
      }
    />
  );
}
