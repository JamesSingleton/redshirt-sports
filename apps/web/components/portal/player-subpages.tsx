import type { PortalPlayerData } from "@redshirt-sports/db/portal";
import { playerPath } from "@redshirt-sports/db/portal";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { SchoolMark } from "@/components/portal/marks";
import {
  headerFacts,
  type PlayerSport,
  playerFullName,
  playerSubpagePath,
  playerVisits,
  profileInterest,
  sportsByActivity,
  type VisitRow,
  type VisitSummary,
} from "@/components/portal/player-format";
import {
  FactsRow,
  SchoolsNote,
  SchoolsTable,
  SectionHead,
  schoolsSummary,
} from "@/components/portal/player-profile";

export type PlayerSubpage = "schools" | "visits";

const TITLES: Record<PlayerSubpage, string> = {
  schools: "Schools & offers",
  visits: "Visits",
};

/** The player's name, facts, and a way back to the profile. */
function SubpageHeader({
  data,
  sport,
  page,
}: {
  data: PortalPlayerData;
  sport: PlayerSport;
  page: PlayerSubpage;
}) {
  const name = playerFullName(data.doc);
  const profile = playerPath(data.doc);
  return (
    <div className="from-muted/60 to-background border-b bg-gradient-to-b">
      <div className="max-w-site mx-auto px-4 pt-5 pb-6 lg:px-6">
        <nav
          className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs"
          aria-label="Breadcrumb"
        >
          <Link
            href={profile}
            className="hover:text-foreground"
            prefetch={false}
          >
            {name}
          </Link>
          <ChevronRight className="size-3 shrink-0" aria-hidden />
          <span className="text-foreground" aria-current="page">
            {TITLES[page]}
          </span>
        </nav>
        <Link
          href={profile}
          prefetch={false}
          className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
        >
          <ChevronLeft className="size-3.5" aria-hidden />
          {name}
        </Link>
        <h1 className="font-display sm:text-headline mt-1 text-[2.1rem] leading-[1.08] font-extrabold">
          {TITLES[page]}
        </h1>
        <FactsRow facts={headerFacts(sport, sport?.recruitments[0])} />
      </div>
    </div>
  );
}

function Shell({
  data,
  page,
  children,
}: {
  data: PortalPlayerData;
  page: PlayerSubpage;
  children: (sport: PlayerSport) => React.ReactNode;
}) {
  // The route 404s a player with no sport (`subpageHasRows`), so there is one.
  const sport = sportsByActivity(data.doc)[0]!;
  return (
    <div className="pb-12">
      <SubpageHeader data={data} sport={sport} page={page} />
      {/* Each page lays out its own columns, like the profile: content, then a 320px side. */}
      <div className="max-w-site mx-auto px-4 lg:px-6">
        <div className="grid gap-8 pt-6">{children(sport)}</div>
      </div>
    </div>
  );
}

/** Every school, grouped by recruitment cycle when the player has more than one. */
export function PlayerSchoolsPage({ data }: { data: PortalPlayerData }) {
  return (
    <Shell data={data} page="schools">
      {(sport) => {
        const rows = profileInterest(data, sport);
        const cycles = [...new Set(rows.map((row) => row.cycleYear))];
        const visits = playerVisits(data, sport);
        return (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="grid min-w-0 content-start gap-8">
              {cycles.map((cycle) => {
                const group = rows.filter((row) => row.cycleYear === cycle);
                return (
                  <section key={cycle}>
                    <SectionHead
                      title={
                        cycles.length > 1 ? `${cycle} cycle` : "Every school"
                      }
                      action={
                        <span className="text-muted-foreground text-xs">
                          {schoolsSummary(group)}
                        </span>
                      }
                    />
                    <SchoolsTable rows={group} currentCycle={cycle} full />
                  </section>
                );
              })}
              <SchoolsNote />
            </div>
            {visits.total > 0 ? (
              <aside className="lg:mt-9">
                <Link
                  href={playerSubpagePath(data.doc, "visits")}
                  prefetch={false}
                  className="bg-card hover:bg-muted/40 group block rounded-xl border px-5 pt-5 pb-4 transition-colors"
                >
                  <span className="font-display block text-xl leading-tight font-extrabold">
                    Visits
                  </span>
                  <span className="text-muted-foreground mt-0.5 block text-sm">
                    {[
                      `${visits.total} visit${visits.total === 1 ? "" : "s"}`,
                      visits.official ? `${visits.official} official` : null,
                      visits.coach
                        ? `${visits.coach} coach visit${visits.coach === 1 ? "" : "s"}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="text-primary mt-3 inline-flex items-center gap-1 text-sm font-semibold group-hover:underline">
                    Every visit
                    <ChevronRight className="size-3.5" aria-hidden />
                  </span>
                </Link>
              </aside>
            ) : null}
          </div>
        );
      }}
    </Shell>
  );
}

function VisitTiles({ visits }: { visits: VisitSummary }) {
  const tiles = [
    { label: "Visits", value: visits.total },
    { label: "Official", value: visits.official },
    { label: "Unofficial", value: visits.unofficial },
    { label: "Coach visits", value: visits.coach },
  ];
  return (
    // Hairlines from the gaps: even lines in a 2×2 grid and in one row.
    <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="bg-card px-4 py-3">
          <dt className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
            {tile.label}
          </dt>
          <dd className="font-display tabular mt-1 text-3xl leading-none font-extrabold">
            {tile.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** "Official visit", or "Coach visit" over the coach's name. */
function VisitType({ row }: { row: VisitRow }) {
  return (
    <>
      <span
        className={cn(
          "text-xs font-semibold",
          row.kind === "official" && "text-new",
        )}
      >
        {row.label}
      </span>
      {row.coach ? (
        <span className="text-muted-foreground block truncate text-xs">
          {row.coach}
        </span>
      ) : null}
    </>
  );
}

const anchor = (key: string) => `visits-${key.replace(/[^a-z0-9-]/gi, "-")}`;

/** Totals, schools ranked by visits, then every visit newest first. */
export function PlayerVisitsPage({ data }: { data: PortalPlayerData }) {
  return (
    <Shell data={data} page="visits">
      {(sport) => {
        const visits = playerVisits(data, sport);
        const firstOf = new Set<string>();
        return (
          <>
            <VisitTiles visits={visits} />
            {/* Every visit on the left; the schools ranked beside it, as the profile's sidebar sits. */}
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section className="lg:order-2">
                <SectionHead
                  title="By school"
                  action={
                    <span className="text-muted-foreground text-xs">
                      {visits.bySchool.length} school
                      {visits.bySchool.length === 1 ? "" : "s"}
                    </span>
                  }
                />
                <ol className="bg-card divide-y rounded-xl border">
                  {visits.bySchool.map((school) => (
                    <li key={school.key}>
                      <a
                        href={`#${anchor(school.key)}`}
                        className="hover:bg-muted/40 flex items-center gap-3 px-4 py-2.5"
                      >
                        <SchoolMark view={school.view} className="size-8" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {school.view?.name ?? "Undisclosed"}
                          </span>
                          <span className="text-muted-foreground block text-xs">
                            {school.line}
                          </span>
                        </span>
                        <span className="font-display tabular text-xl font-extrabold">
                          {school.count}
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>
              </section>
              <section className="lg:order-1">
                <SectionHead
                  title="Every visit"
                  action={
                    <span className="text-muted-foreground text-xs">
                      Newest first
                      {visits.scheduled
                        ? ` · ${visits.scheduled} scheduled`
                        : ""}
                    </span>
                  }
                />
                <div className="bg-card overflow-hidden rounded-xl border">
                  <table className="w-full table-fixed text-sm">
                    <caption className="sr-only">
                      Every reported visit, newest first
                    </caption>
                    <thead>
                      <tr className="text-muted-foreground border-b text-left text-[11px] tracking-wide uppercase">
                        <th
                          scope="col"
                          className="h-9 py-2 pr-2 pl-4 font-semibold"
                        >
                          School
                        </th>
                        <th
                          scope="col"
                          className="hidden h-9 w-44 p-2 font-semibold sm:table-cell"
                        >
                          Type
                        </th>
                        <th
                          scope="col"
                          className="h-9 w-[6.5rem] py-2 pr-4 pl-2 text-right font-semibold sm:w-32"
                        >
                          Date
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visits.rows.map((row) => {
                        const key = row.view?.key ?? `undisclosed-${row.key}`;
                        const first = !firstOf.has(key);
                        firstOf.add(key);
                        return (
                          <tr
                            key={row.key}
                            id={first ? anchor(key) : undefined}
                            className="scroll-mt-24 border-b last:border-0"
                          >
                            <th
                              scope="row"
                              className="py-2.5 pr-2 pl-4 text-left font-normal"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <SchoolMark
                                  view={row.view}
                                  className="size-7"
                                />
                                <span className="min-w-0">
                                  <span className="block font-semibold sm:truncate">
                                    {row.view?.name ?? "Undisclosed"}
                                  </span>
                                  {/* Phones: the type sits under the school instead of in its own column. */}
                                  <span className="block sm:hidden">
                                    <VisitType row={row} />
                                  </span>
                                </span>
                              </div>
                            </th>
                            <td className="hidden p-2 sm:table-cell">
                              <VisitType row={row} />
                            </td>
                            <td className="text-muted-foreground tabular py-2.5 pr-4 pl-2 text-right text-xs whitespace-nowrap">
                              {row.date}
                              {row.scheduled ? (
                                <span className="text-foreground block text-[11px] font-semibold">
                                  Scheduled
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </>
        );
      }}
    </Shell>
  );
}

/** Whether a page has anything to show; an empty one is a 404. */
export function subpageHasRows(data: PortalPlayerData, page: PlayerSubpage) {
  const [sport] = sportsByActivity(data.doc);
  if (!sport) return false;
  return page === "schools"
    ? profileInterest(data, sport).length > 0
    : playerVisits(data, sport).total > 0;
}
