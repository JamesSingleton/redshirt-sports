import { auth } from "@redshirt-sports/auth/server";
import {
  arePollRankingsPublished,
  getPollBySportAndSlug,
  getSportIdBySlug,
  getUserDisplayFields,
  getVoterBallots,
  requireVotingSeasonInfo,
  resolveWeekIdForLegacyWeek,
  type SportParam,
} from "@redshirt-sports/db/queries";
import { client, urlFor } from "@redshirt-sports/sanity/client";
import { schoolsByIdQuery } from "@redshirt-sports/sanity/queries";
import { buttonVariants } from "@redshirt-sports/ui/components/button";
import { Skeleton } from "@redshirt-sports/ui/components/skeleton";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { BallotShare } from "@/components/rankings/ballot-share";
import CustomImage from "@/components/sanity-image";
import type { BallotShareInput } from "@/lib/ballot-share";
import { getBaseUrl } from "@/lib/get-base-url";
import { fetchGlobalSeoSettings } from "@/lib/global-seo-settings";
import { pollDivisionLabel } from "@/lib/rankings-widget-data";
import { noIndexRobots } from "@/lib/seo";
import { transformBallotToTeamIds } from "@/utils/process-ballots";

function generateConfirmationHeader(sport: string, division: string) {
  const sportNames = {
    football: "College Football",
    "mens-basketball": "Men's College Basketball",
    "womens-basketball": "Women's College Basketball",
  };

  const divisionNames = {
    fbs: "Football Bowl Subdivision (FBS)",
    fcs: "Football Championship Subdivision (FCS)",
    d2: "Division II",
    d3: "Division III",
    "mid-major": "Mid-Major Conferences",
    "power-conferences": "Power Conferences",
  };

  const sportName = sportNames[sport as keyof typeof sportNames] || sport;
  const divisionName =
    divisionNames[division as keyof typeof divisionNames] || division;

  return {
    title: `Your ${divisionName} ${sportName} Top 25 Vote is In!`,
  };
}

export const metadata: Metadata = {
  title: "Vote Confirmation",
  description: "Your Top 25 ballot has been submitted.",
  robots: noIndexRobots,
};

export default function VoteConfirmationPage({
  params,
}: {
  params: Promise<{ sport: string; division: string }>;
}) {
  return (
    <Suspense fallback={<VoteConfirmationSkeleton />}>
      <VoteConfirmationContent params={params} />
    </Suspense>
  );
}

const BALLOT_SIZE = 25;

/**
 * Same boxes as `VoteConfirmationContent`, so nothing moves when the ballot
 * streams in. Voters arrive here from `router.push` after the ballot POST,
 * well over 500ms after their click, so the browser counts any movement as
 * layout shift. With no fallback, the page was an empty main and the footer,
 * and the ballot then pushed the footer down the screen (CLS near 1.0 on
 * phones). Keep the classes in step with the real page below.
 */
export function VoteConfirmationSkeleton() {
  return (
    <div
      className="container flex flex-1 flex-col items-center justify-center gap-8 px-4 py-8"
      aria-busy="true"
      data-testid="vote-confirmation-skeleton"
    >
      <span className="sr-only">Loading your ballot</span>
      {/* Heading (text-3xl, 2.25rem lines) and two text-base paragraphs; the
          long division title wraps to three lines on phones, one on xl. */}
      <div className="flex w-full flex-col items-center space-y-4 text-center">
        <Skeleton className="h-27 w-full max-w-3xl sm:h-18 xl:h-9" />
        <Skeleton className="h-18 w-full max-w-2xl sm:h-12 lg:h-6" />
        <Skeleton className="h-12 w-full max-w-xl sm:h-6" />
      </div>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
        {Array.from({ length: BALLOT_SIZE }, (_, index) => (
          <div className="flex flex-col items-center gap-2" key={index}>
            <Skeleton className="h-16 w-16 rounded-full" />
            <Skeleton className="h-6 w-20" />
          </div>
        ))}
      </div>
      {/* BallotShare: heading, 4:5 preview, two buttons. */}
      <div className="flex w-full max-w-md flex-col items-center gap-4">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="aspect-[4/5] w-full rounded-lg" />
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-36" />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-28" />
      </div>
    </div>
  );
}

/** Exported for Vitest — confirmation body without Suspense wrapper. */
export async function VoteConfirmationContent({
  params,
}: {
  params: Promise<{ sport: string; division: string }>;
}) {
  // A voter's own ballot for the current week: never part of a prerendered shell.
  // Without this, the on-demand shell for a new sport/division got as far as the
  // season lookup, whose `new Date()` default Next.js rejects while prerendering.
  await connection();
  const { sport, division } = await params;
  const header = generateConfirmationHeader(sport, division);
  const { userId } = await auth.protect();

  const sportId = await getSportIdBySlug(sport as SportParam);
  const season = sportId ? await requireVotingSeasonInfo(sportId, sport) : null;
  const year = season?.year ?? 0;
  const votingWeek = season?.votingWeek ?? 0;

  const ballot = await getVoterBallots({
    year,
    week: votingWeek,
    division,
    sportId: sportId || "",
    userId: userId,
  });

  if (userId && !ballot.length) {
    redirect(`/vote/college/${sport}/${division}`);
  }

  const poll =
    sportId != null && sportId !== ""
      ? await getPollBySportAndSlug({ sportId, slug: division })
      : null;
  const weekId =
    poll && sportId
      ? await resolveWeekIdForLegacyWeek({
          sportId,
          year,
          legacyWeek: votingWeek,
        })
      : null;
  const published =
    poll && weekId
      ? await arePollRankingsPublished({ pollId: poll.id, weekId })
      : false;
  const canEdit = !published;

  const [schools, voter, settings] = await Promise.all([
    client.fetch(schoolsByIdQuery, {
      ids: transformBallotToTeamIds(ballot),
    }),
    getUserDisplayFields(userId),
    fetchGlobalSeoSettings(),
  ]);

  const baseUrl = getBaseUrl();
  const share: BallotShareInput = {
    poll: pollDivisionLabel(division),
    season: year,
    week: votingWeek,
    voterName: `${voter?.firstName ?? ""} ${voter?.lastName ?? ""}`.trim(),
    voterOutlet: voter?.organization ?? "",
    teams: schools.map((school, index) => ({
      rank: index + 1,
      name: school.shortName ?? school.name ?? "",
      abbreviation: school.abbreviation ?? school.shortName ?? "",
      logoUrl: school.image?.asset
        ? urlFor(school.image).width(128).height(128).url()
        : null,
    })),
    wordmarkUrl: settings?.footerLogoDarkMode?.asset
      ? urlFor(settings.footerLogoDarkMode).width(800).url()
      : null,
  };

  return (
    <div className="container flex flex-1 flex-col items-center justify-center gap-8 px-4 py-8">
      <div className="space-y-4 text-center">
        <h1 className="text-3xl font-bold">{header?.title}</h1>
        <p className="text-muted-foreground">
          Thank you for casting your vote. Your rankings have been successfully
          submitted.
        </p>
        {canEdit ? (
          <p className="text-muted-foreground">
            You can edit your ballot until this week&apos;s rankings are
            published.
          </p>
        ) : (
          <p className="text-muted-foreground">
            This week&apos;s rankings have been published, so your ballot is
            locked.
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
        {schools.map((school, index) => (
          <div className="flex flex-col items-center gap-2" key={school._id}>
            <div className="flex h-16 w-16 flex-col justify-center">
              <CustomImage image={school.image} width={60} height={60} />
            </div>
            <p className="text-center font-semibold">
              {index + 1}.{" "}
              {school.shortName ?? school.abbreviation ?? school.name}
            </p>
          </div>
        ))}
      </div>
      <BallotShare
        input={share}
        pollUrl={`${baseUrl}/college/${sport}/rankings/${division}`}
      />
      <div className="flex flex-wrap items-center justify-center gap-3">
        {canEdit ? (
          <Link
            href={`/vote/college/${sport}/${division}?edit=1`}
            className={buttonVariants()}
          >
            Edit ballot
          </Link>
        ) : null}
        <Link
          href="/"
          className={buttonVariants({
            variant: canEdit ? "outline" : "default",
          })}
        >
          Return Home
        </Link>
      </div>
    </div>
  );
}
