import {
  PORTAL_SPORT_SLUGS,
  playerPath,
  sliceWire,
  wirePlayerCount,
} from "@redshirt-sports/db/portal";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLdScript } from "@/components/json-ld";
import {
  EMPTY_FILTERS,
  filterWirePlayers,
  groupWirePlayers,
  playerName,
  portalSportLabel,
  TRACKER_COPY,
  type TrackerKind,
  wireCounts,
} from "@/components/portal/wire-format";
import { WireScope } from "@/components/portal/wire-scope";
import { WireView } from "@/components/portal/wire-view";
import { buildIndexedPageJsonLd } from "@/lib/page-json-ld";
import {
  getCachedPortalCycles,
  getCachedPortalWire,
  isPortalSport,
  portalWireJsonPath,
  portalWirePath,
  WIRE_FIRST_PLAYERS,
} from "@/lib/portal-data";
import { sportHubPath, sportNavLabel } from "@/lib/sport-nav";

export { portalSportLabel };

export function portalWireTitle(
  sport: string,
  cycleYear: number,
  kind: TrackerKind = "transfer",
) {
  return kind === "high_school"
    ? `${sportNavLabel(sport, sport)} Recruiting: Class of ${cycleYear}`
    : `${sportNavLabel(sport, sport)} Transfer Portal ${cycleYear}`;
}

/** The page description, shared by the metadata and the JSON-LD. */
export function portalWireDescription(
  sport: string,
  cycleYear: number,
  kind: TrackerKind = "transfer",
) {
  return kind === "high_school"
    ? `Every ${sportNavLabel(sport, sport)} recruit in the class of ${cycleYear} we track: who's uncommitted, and who committed where.`
    : `Every ${sportNavLabel(sport, sport)} player in the ${cycleYear} transfer portal: who entered, who committed where, and who withdrew.`;
}

/**
 * One sport's tracker for one cycle: the transfer portal's, or high school
 * recruiting's (a cycle there is a class). `cycleYear` is null on the bare
 * URL, which shows the newest cycle.
 */
export async function WirePage({
  sport,
  cycleYear,
  kind = "transfer",
}: {
  sport: string;
  cycleYear: number | null;
  kind?: TrackerKind;
}) {
  if (!isPortalSport(sport)) notFound();
  const { cycles, current } = await getCachedPortalCycles(sport, kind);
  const year = cycleYear ?? current;
  // A past cycle with nothing published isn't a page.
  if (
    cycleYear !== null &&
    cycleYear !== current &&
    !cycles.includes(cycleYear)
  ) {
    notFound();
  }
  const wire = await getCachedPortalWire(sport, year, kind);
  if (!wire) notFound();

  const years = [...new Set([current, ...cycles])].sort((a, b) => b - a);
  const copy = TRACKER_COPY[kind];
  const scope = {
    kind,
    sport,
    sports: PORTAL_SPORT_SLUGS.map((slug) => ({
      slug,
      label: portalSportLabel(slug),
    })),
    year,
    years,
    currentYear: current,
  };

  const path = portalWirePath(sport, cycleYear ?? undefined, kind);
  const sportLabel = sportNavLabel(sport, sport);
  const first = sliceWire(wire, WIRE_FIRST_PLAYERS);
  // The players the page renders, newest first, as the page's item list.
  const items = [
    ...new Map(
      groupWirePlayers(first.rows).map(({ latest }) => [
        latest.playerId,
        {
          name: playerName(latest),
          path: playerPath({ id: latest.playerId, slug: latest.slug }),
        },
      ]),
    ).values(),
  ];

  return (
    <div className="pb-12">
      <JsonLdScript
        id={`${kind === "high_school" ? "recruiting" : "portal-wire"}-${sport}-${year}`}
        data={buildIndexedPageJsonLd({
          pageType: "CollectionPage",
          name: portalWireTitle(sport, year, kind),
          description: portalWireDescription(sport, year, kind),
          path,
          items,
          breadcrumbs: [
            { name: "Home", path: "/" },
            { name: "College", path: "/college/news" },
            { name: sportLabel, path: sportHubPath(sport) },
            { name: copy.name, path: portalWirePath(sport, undefined, kind) },
            ...(cycleYear === null ? [] : [{ name: String(year), path }]),
          ],
        })}
      />
      <div className="pt-5">
        <nav
          className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs"
          aria-label="Breadcrumb"
        >
          <Link href={sportHubPath(sport)} className="hover:text-foreground">
            {sportNavLabel(sport, sport)}
          </Link>
          <ChevronRight className="size-3 shrink-0" aria-hidden />
          <span className="text-foreground">{copy.name}</span>
        </nav>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-display text-[2.6rem] leading-[1.08] font-extrabold md:text-[3.4rem]">
            {kind === "high_school"
              ? `Class of ${year} ${portalSportLabel(sport)}`
              : `${year} ${portalSportLabel(sport)}`}
            <span className="text-muted-foreground block">{copy.name}</span>
          </h1>
          {/* Season and sport pick the page; the filters below narrow it. */}
          <div className="flex gap-2">
            <WireScope {...scope} triggerClassName="h-9 shadow-xs" />
          </div>
        </div>
      </div>
      <div className="pt-5">
        <WireView
          initial={first}
          initialCounts={wireCounts(filterWirePlayers(wire, EMPTY_FILTERS))}
          totalPlayers={wirePlayerCount(wire.rows)}
          jsonUrl={portalWireJsonPath(sport, year, kind)}
          scope={scope}
        />
      </div>
    </div>
  );
}

export function WirePageSkeleton() {
  return (
    <div className="flex flex-col gap-4 pt-5 pb-12" aria-busy>
      <div className="bg-muted h-3 w-40 animate-pulse rounded" />
      <div className="bg-muted h-24 w-80 max-w-full animate-pulse rounded" />
      <div className="bg-muted h-36 w-full animate-pulse rounded-xl" />
      <div className="bg-muted h-24 w-full animate-pulse rounded-xl" />
      <div className="bg-muted h-96 w-full animate-pulse rounded-xl" />
    </div>
  );
}
