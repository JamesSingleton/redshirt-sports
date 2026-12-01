import {
  type PortalPlayerData,
  type PortalWireData,
  playerPath,
} from "@redshirt-sports/db/portal";
import { cn } from "@redshirt-sports/ui/lib/utils";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Info,
  PenLine,
  Play,
  School,
  Undo2,
  X,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { HomePost } from "@/components/home/home-page-content";
import { JsonLdScript } from "@/components/json-ld";
import { JourneyMore } from "@/components/portal/journey-more";
import { GradCap, SchoolMark, StatusPill } from "@/components/portal/marks";
import {
  type FilmView,
  filmView,
  formatSchoolCount,
  type HeaderFact,
  headerFacts,
  highSchoolStop,
  type InterestRow,
  isHighSchool,
  type JourneyEventKind,
  type JourneyStop,
  journeyStops,
  type MoveCard,
  moveCard,
  type PlayerSport,
  playerFullName,
  playerHometown,
  playerJsonLd,
  playerSubpagePath,
  playerVisits,
  profileInterest,
  type SideList,
  sideLists,
  sportsByActivity,
} from "@/components/portal/player-format";
import {
  formatWireDate,
  schoolView,
  type WireSchoolView,
} from "@/components/portal/wire-format";
import { RankingsShareButton } from "@/components/rankings/rankings-share-button";
import CustomImage from "@/components/sanity-image";
import { postArchiveKicker } from "@/lib/news-archive";
import { portalWirePath } from "@/lib/portal-data";
import { sportHubPath, sportNavLabel } from "@/lib/sport-nav";

/**
 * The header's player block. Phones: headshot and name side by side, the
 * facts full width under both. Tablet up: the facts under the name, beside
 * the headshot. The skeleton uses the same grid, so nothing shifts.
 */
const HEADER_GRID =
  "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-4 [grid-template-areas:'photo_name'_'facts_facts'] md:grid-rows-[auto_1fr] md:gap-y-0 md:[grid-template-areas:'photo_name'_'photo_facts'] lg:gap-x-6";

/**
 * The headshot square: 100px on phones, 160 on tablets, 300 on desktop. The
 * skeleton uses the same size, so nothing moves when the page streams in.
 */
const HEADSHOT_SIZE = "size-[100px] shrink-0 md:size-40 lg:size-[300px]";

/** How many journey stops show before "Show all". */
const JOURNEY_SHOWN = 4;
/** Film cards before "Show all". */
const FILM_SHOWN = 4;

const sectionTitle = "font-display text-2xl leading-[1.08] font-extrabold";

export function SectionHead({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className={sectionTitle}>{title}</h2>
      {action}
    </div>
  );
}

export function MoreLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="text-primary inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:underline"
    >
      {children}
      <ChevronRight className="size-3.5" aria-hidden />
    </Link>
  );
}

export function Note({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-muted-foreground flex items-start gap-1.5 text-[11px]",
        className,
      )}
    >
      <Info className="size-3.5 shrink-0 translate-y-px" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function SchoolCell({
  view,
  name,
  muted = false,
}: {
  view: WireSchoolView | null;
  /** For a school we have no page for, such as a high school. */
  name?: string;
  muted?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {!view && name ? (
        // A high school: the cap the journey uses, not the dashed "undecided" mark.
        <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-full border">
          <GraduationCap className="size-4" aria-hidden />
        </span>
      ) : (
        <SchoolMark view={view} faded={muted} />
      )}
      <div
        className={cn(
          "min-w-0 truncate text-sm font-semibold",
          muted && "text-muted-foreground",
        )}
      >
        {view?.name ?? name ?? "Undisclosed"}
      </div>
    </div>
  );
}

// ---------- Header ----------

function MoveCardView({ move }: { move: MoveCard }) {
  const { to } = move;
  const label =
    "text-muted-foreground mb-2 text-[11px] font-semibold tracking-wide uppercase";
  return (
    <div className="bg-card rounded-xl border p-3">
      {/*
        Each label comes right before its school in the markup, so a screen
        reader hears them in pairs; the grid puts both labels on one row and
        both schools on the next, so they line up whatever their heights.
      */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] grid-rows-[auto_auto] items-center gap-x-2">
        <div className={cn(label, "col-start-1 row-start-1")}>
          {move.labels[0]}
        </div>
        <div className="col-start-1 row-start-2 min-w-0">
          <SchoolCell
            view={move.from}
            name={move.fromName}
            muted={to.kind === "school"}
          />
        </div>
        <span
          className="text-muted-foreground col-start-2 row-start-2"
          aria-hidden
        >
          {to.kind === "returning" ? (
            <ChevronLeft className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
        </span>
        <div className={cn(label, "col-start-3 row-start-1")}>
          {move.labels[1]}
        </div>
        <div className="col-start-3 row-start-2 min-w-0">
          {to.kind === "school" ? (
            <SchoolCell view={to.view} />
          ) : to.kind === "undecided" ? (
            <div className="flex min-w-0 items-center gap-2.5">
              <SchoolMark view={null} />
              <div className="min-w-0">
                <div className="text-muted-foreground text-sm font-semibold">
                  Undecided
                </div>
                <div className="text-muted-foreground text-[11px]">
                  No commitment reported
                </div>
              </div>
            </div>
          ) : (
            <div className="text-muted-foreground flex min-h-9 min-w-0 items-center text-sm font-semibold">
              Returning to {to.name}
            </div>
          )}
        </div>
      </div>
      <div className="text-muted-foreground mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t pt-2.5 text-xs">
        <StatusPill status={move.status} label={move.statusLabel} />
        <span className="tabular">{move.statusLine}</span>
        <span className="tabular basis-full">{move.details.join(" · ")}</span>
      </div>
    </div>
  );
}

/** Number, position, size, class: label over value, hairlines between. */
/**
 * Number, position, size, class: label over value, hairlines between.
 * `inline` sits under the player's name, beside the headshot: no rule above,
 * and it wraps rather than squeezing when the name column is narrow.
 */
export function FactsRow({
  facts,
  inline = false,
}: {
  facts: HeaderFact[];
  inline?: boolean;
}) {
  if (facts.length === 0) return null;
  return (
    <dl
      className={
        inline
          ? "flex flex-wrap gap-y-2 divide-x md:mt-4"
          : "mt-5 grid grid-cols-2 gap-y-3 border-t pt-4 sm:flex sm:gap-y-0 sm:divide-x"
      }
    >
      {facts.map((fact) => (
        <div
          key={fact.label}
          className={cn(
            "min-w-0 first:pl-0 last:pr-0",
            inline ? "px-4 sm:px-5" : "sm:px-5 sm:first:pl-0 sm:last:pr-0",
          )}
        >
          <dt className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
            {fact.label}
          </dt>
          <dd
            className={cn(
              "font-display tabular mt-1 leading-none font-extrabold",
              "text-2xl lg:text-[1.75rem]",
            )}
          >
            {fact.full ? (
              <abbr title={fact.full} className="no-underline">
                {fact.value}
              </abbr>
            ) : (
              fact.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Band({
  data,
  sport,
  breadcrumbs,
}: {
  data: PortalPlayerData;
  sport: PlayerSport | undefined;
  breadcrumbs: { name: string; path: string }[];
}) {
  const { doc } = data;
  const latest = sport?.recruitments[0];
  const name = playerFullName(doc);
  const highSchool = isHighSchool(latest);
  // The school they're headed to, or at: its logo sits on the headshot's
  // corner. A high school recruit has no college to show until they commit.
  const headed =
    latest &&
    (latest.status === "committed" ||
      latest.status === "signed" ||
      latest.status === "enrolled")
      ? latest.destination
      : highSchool
        ? undefined
        : latest?.origin;
  const headedView = schoolView(data, headed);
  const hometown = playerHometown(doc);
  const facts = headerFacts(sport, latest);

  return (
    <div className="from-muted/60 to-background border-b bg-gradient-to-b">
      <div className="max-w-site mx-auto px-4 pt-5 pb-6 lg:px-6">
        <nav
          className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs"
          aria-label="Breadcrumb"
        >
          {breadcrumbs.slice(1, -1).map((crumb) => (
            <span key={crumb.path} className="flex items-center gap-1">
              <Link
                href={crumb.path}
                className="hover:text-foreground"
                prefetch={false}
              >
                {crumb.name}
              </Link>
              <ChevronRight className="size-3 shrink-0" aria-hidden />
            </span>
          ))}
          <span className="text-foreground" aria-current="page">
            {name}
          </span>
        </nav>

        {/*
          One row on desktop: the player, the move, then share. On phones the
          move card drops under the player and share sits top right.
        */}
        <div className="relative mt-4 flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-8">
          <div className="min-w-0 flex-1">
            <div className={HEADER_GRID}>
              <div className="relative shrink-0 [grid-area:photo]">
                <div
                  className={cn(
                    "from-muted to-muted/40 text-muted-foreground/35 relative overflow-hidden rounded-xl bg-gradient-to-b lg:rounded-2xl",
                    HEADSHOT_SIZE,
                  )}
                >
                  {/* No headshots yet: a silhouette in theme colors, so it reads as a photo slot in light and dark. */}
                  <svg
                    viewBox="0 0 120 120"
                    className="absolute inset-0 size-full"
                    aria-hidden
                  >
                    {/* Portrait proportions: the head about half the shoulders' width, the shoulders a low curve. */}
                    <circle cx="60" cy="50" r="21" fill="currentColor" />
                    <path
                      d="M20 120C20 96 38 80 60 80s40 16 40 40z"
                      fill="currentColor"
                    />
                  </svg>
                </div>
                {headedView ? (
                  <SchoolMark
                    view={headedView}
                    className="ring-background absolute -right-2.5 -bottom-2.5 size-10 ring-4 lg:-right-3 lg:-bottom-3 lg:size-16"
                  />
                ) : null}
              </div>
              {/* Clear of the share button, which sits top right until desktop. */}
              <div className="min-w-0 pt-0.5 pr-12 [grid-area:name] lg:pr-0">
                <h1 className="font-display sm:text-headline lg:text-headline-lg flex flex-wrap items-center gap-x-3 text-[2.1rem] leading-[1.08] font-extrabold">
                  {name}
                  {latest?.isGradTransfer && !highSchool ? (
                    <GradCap iconClassName="size-7" />
                  ) : null}
                </h1>
                {headedView || hometown ? (
                  <p className="text-muted-foreground mt-2 text-sm">
                    {headedView ? (
                      <span className="text-foreground font-semibold">
                        {headedView.name}
                      </span>
                    ) : null}
                    {headedView && hometown ? " · " : null}
                    {hometown ? (
                      <span>
                        <span className="sr-only">From </span>
                        <span>{hometown}</span>
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
              <div className="min-w-0 [grid-area:facts]">
                <FactsRow facts={facts} inline />
              </div>
            </div>
          </div>
          {latest ? (
            <div className="lg:w-[400px] lg:shrink-0">
              <MoveCardView move={moveCard(data, latest)} />
            </div>
          ) : null}
          <div className="absolute top-0 right-0 lg:static">
            <RankingsShareButton title={name} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Main modules ----------

const EVENT_ICONS: Record<
  JourneyEventKind,
  { icon: typeof Check; className: string }
> = {
  portal: { icon: ArrowLeftRight, className: "text-up" },
  commit: { icon: Check, className: "text-primary" },
  decommit: { icon: X, className: "text-muted-foreground" },
  sign: { icon: PenLine, className: "text-primary" },
  enroll: { icon: School, className: "text-primary" },
  withdraw: { icon: Undo2, className: "text-muted-foreground" },
};

function StopNode({ stop }: { stop: JourneyStop }) {
  if (stop.kind === "high-school") {
    return (
      <span className="bg-muted text-muted-foreground flex size-9 items-center justify-center rounded-full border">
        <GraduationCap className="size-4" aria-hidden />
      </span>
    );
  }
  return (
    <SchoolMark
      view={stop.view}
      ring={stop.kind === "next" && stop.view !== null}
    />
  );
}

function StopItem({ stop, last }: { stop: JourneyStop; last: boolean }) {
  return (
    <li className="relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3 pb-4 last:pb-0">
      {last ? null : (
        <span
          className="bg-border absolute top-10 bottom-0 left-[17px] w-px"
          aria-hidden
        />
      )}
      <StopNode stop={stop} />
      <div className="min-w-0 pt-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={cn(
                "font-display text-lg leading-tight font-bold",
                stop.kind === "next" && !stop.view && "text-muted-foreground",
              )}
            >
              {stop.name}
            </span>
            {stop.status ? (
              <StatusPill
                status={stop.status}
                label={stop.statusLabel}
                className="h-5 px-2 text-[10px]"
              />
            ) : null}
          </div>
          {stop.years ? (
            <span className="text-muted-foreground tabular shrink-0 text-xs font-semibold">
              {stop.years}
            </span>
          ) : null}
        </div>
        {stop.line ? (
          <div className="text-muted-foreground text-xs">{stop.line}</div>
        ) : null}
        {stop.events.length ? (
          <ul className="mt-1.5 grid gap-1">
            {stop.events.map((event) => {
              const { icon: Icon, className } = EVENT_ICONS[event.kind];
              return (
                <li
                  key={event.id}
                  className={cn(
                    "flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs",
                    event.superseded && "text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-medium",
                      event.superseded && "line-through",
                    )}
                  >
                    <Icon
                      className={cn("size-3.5", !event.superseded && className)}
                      aria-hidden
                    />
                    {event.label}
                  </span>
                  <span className="text-muted-foreground tabular">
                    {event.date}
                  </span>
                  {/* Strikethrough isn't announced; the word is. */}
                  {event.superseded ? (
                    <span className="text-muted-foreground text-[10px] font-semibold uppercase">
                      Dropped
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

function Journey({
  data,
  sport,
}: {
  data: PortalPlayerData;
  sport: PlayerSport;
}) {
  const highSchool = highSchoolStop(data.doc, data, sport);
  const stops = [
    ...journeyStops(data, sport),
    ...(highSchool ? [highSchool] : []),
  ];
  if (stops.length === 0) return null;
  // Fold only when it hides at least two: "+1" saves nothing.
  const fold = stops.length > JOURNEY_SHOWN + 1;
  const shown = fold ? stops.slice(0, JOURNEY_SHOWN) : stops;
  const hidden = fold ? stops.slice(JOURNEY_SHOWN) : [];
  return (
    <section>
      <SectionHead
        title="Journey"
        action={
          <span className="text-muted-foreground text-xs">
            {stops.length} stop{stops.length === 1 ? "" : "s"} · newest first
          </span>
        }
      />
      <div className="bg-card rounded-xl border p-4 lg:p-5">
        <ol className="grid">
          {shown.map((stop, index) => (
            <StopItem
              key={stop.key}
              stop={stop}
              last={index === stops.length - 1}
            />
          ))}
          {hidden.length ? (
            <JourneyMore
              total={stops.length}
              earlier={hidden.map((stop) => stop.name)}
            >
              {hidden.map((stop, index) => (
                <StopItem
                  key={stop.key}
                  stop={stop}
                  last={index === hidden.length - 1}
                />
              ))}
            </JourneyMore>
          ) : null}
        </ol>
      </div>
    </section>
  );
}

const INTEREST_PILLS: Record<string, string> = {
  visited: "border-new/40 text-new",
  visit_scheduled: "bg-secondary text-secondary-foreground border-transparent",
  coach_visit: "border-new/40 text-new",
};

/** How many schools the profile lists before "All N schools". */
const SCHOOLS_SHOWN = 10;

function InterestPill({ row }: { row: InterestRow }) {
  if (row.status === "committed") {
    return <StatusPill status="committed" className="h-5 px-2 text-[10px]" />;
  }
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full border px-2 text-[10px] font-semibold whitespace-nowrap",
        INTEREST_PILLS[row.status],
      )}
    >
      {row.label}
    </span>
  );
}

/**
 * One row per school, strongest first (the order `profileInterest` sorts by).
 * A school's recruiter and other facts sit under its name: truncated to a
 * line on the profile, in full on the schools page.
 */
export function SchoolsTable({
  rows,
  currentCycle,
  full = false,
}: {
  rows: InterestRow[];
  currentCycle: number | undefined;
  full?: boolean;
}) {
  const line = full ? "" : "sm:truncate";
  return (
    <div className="bg-card overflow-hidden rounded-xl border">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">
          Schools reported to have offered, contacted, or hosted the player
        </caption>
        <thead>
          <tr className="text-muted-foreground border-b text-left text-[11px] tracking-wide uppercase">
            <th scope="col" className="h-9 py-2 pr-2 pl-4 font-semibold">
              School
            </th>
            <th
              scope="col"
              className="hidden h-9 w-44 p-2 font-semibold sm:table-cell"
            >
              Status
            </th>
            <th
              scope="col"
              className="h-9 w-[4.5rem] py-2 pr-4 pl-2 text-right font-semibold sm:w-28"
            >
              Date
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const committed = row.status === "committed";
            return (
              <tr
                key={row.key}
                className={cn(
                  "border-b last:border-0",
                  committed && "bg-primary/5",
                )}
              >
                <th
                  scope="row"
                  className={cn(
                    "py-2.5 pr-2 pl-4 text-left font-normal",
                    committed && "shadow-[inset_3px_0_0_var(--color-primary)]",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <SchoolMark view={row.view} className="size-8" />
                    <div className="min-w-0">
                      <div className={cn("font-semibold", line)}>
                        {row.view?.name ?? "Undisclosed"}
                      </div>
                      {/* Phones: the status sits under the name instead of in its own column. */}
                      <div className="mt-1 sm:hidden">
                        <InterestPill row={row} />
                      </div>
                      {row.recruitedBy ? (
                        <div className={cn("mt-0.5 text-xs", line)}>
                          <span className="text-muted-foreground">
                            Recruited by{" "}
                          </span>
                          <span className="font-medium">{row.recruitedBy}</span>
                        </div>
                      ) : null}
                      {row.detail ? (
                        <div
                          className={cn(
                            "text-muted-foreground mt-0.5 text-xs",
                            line,
                          )}
                        >
                          {row.detail}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </th>
                <td className="hidden p-2 sm:table-cell">
                  <InterestPill row={row} />
                </td>
                <td className="text-muted-foreground tabular py-2.5 pr-4 pl-2 text-right text-xs whitespace-nowrap">
                  {row.date}
                  {row.cycleYear !== currentCycle ? (
                    <span className="block text-[11px]">
                      {row.cycleYear} cycle
                    </span>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SchoolsNote() {
  return (
    <Note className="mt-2">
      Only schools named in Redshirt reporting. Not predictions: Redshirt
      doesn&apos;t forecast commitments.
    </Note>
  );
}

/** "5 schools reported · 1 visited · 2 visits scheduled". */
export function schoolsSummary(rows: InterestRow[]) {
  const count = (status: string) =>
    rows.filter((row) => row.status === status).length;
  return [
    `${formatSchoolCount(rows.length)} reported`,
    count("visited") ? `${count("visited")} visited` : null,
    count("visit_scheduled")
      ? `${count("visit_scheduled")} visit${count("visit_scheduled") === 1 ? "" : "s"} scheduled`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Offers, contact, and visits: the strongest ten schools, with links to every
 * school and every visit when there's more to see.
 */
function Schools({
  data,
  sport,
}: {
  data: PortalPlayerData;
  sport: PlayerSport;
}) {
  const rows = profileInterest(data, sport);
  if (rows.length === 0) return null;
  const visits = playerVisits(data, sport);
  const more = rows.length > SCHOOLS_SHOWN;
  return (
    <section>
      <SectionHead
        title="Schools"
        action={
          <span className="text-muted-foreground text-xs">
            {schoolsSummary(rows)}
          </span>
        }
      />
      <SchoolsTable
        rows={rows.slice(0, SCHOOLS_SHOWN)}
        currentCycle={sport.recruitments[0]?.cycleYear}
      />
      {more || visits.total > 0 ? (
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          {more ? (
            <MoreLink href={playerSubpagePath(data.doc, "schools")}>
              All {rows.length} schools
            </MoreLink>
          ) : null}
          {visits.total > 0 ? (
            <MoreLink href={playerSubpagePath(data.doc, "visits")}>
              {visits.total} visit{visits.total === 1 ? "" : "s"}
              {visits.official ? ` · ${visits.official} official` : ""}
            </MoreLink>
          ) : null}
        </div>
      ) : null}
      <SchoolsNote />
    </section>
  );
}

function FilmCard({ film }: { film: FilmView }) {
  const meta = [film.site, film.kind, film.date].filter(Boolean).join(" · ");
  return (
    <li>
      <a
        href={film.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="bg-card hover:bg-muted/40 group flex h-full items-center gap-3 rounded-xl border p-3 transition-colors"
      >
        <span
          className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-lg"
          aria-hidden
        >
          <Play className="size-5 fill-current" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm leading-snug font-semibold group-hover:underline">
            {film.title}
          </span>
          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
            {meta}
          </span>
        </span>
        <ExternalLink
          className="text-muted-foreground size-4 shrink-0"
          aria-hidden
        />
        <span className="sr-only">(opens {film.site})</span>
      </a>
    </li>
  );
}

/** Links to film on Hudl, YouTube and the like. We link out; nothing embeds. */
function Film({
  sport,
  suggestHref,
}: {
  sport: PlayerSport;
  suggestHref: string;
}) {
  const film = (sport.film ?? []).map(filmView);
  if (film.length === 0) return null;
  const more = film.length > FILM_SHOWN;
  return (
    <section>
      <SectionHead
        title="Film"
        action={
          <span className="text-muted-foreground text-xs">
            {film.length} link{film.length === 1 ? "" : "s"} · opens off-site
          </span>
        }
      />
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {film.slice(0, FILM_SHOWN).map((item) => (
          <FilmCard key={item.id} film={item} />
        ))}
      </ul>
      {more ? (
        <details className="group mt-2">
          <summary className="text-primary inline-flex cursor-pointer list-none items-center gap-1 text-sm font-semibold hover:underline [&::-webkit-details-marker]:hidden">
            All {film.length} film links
            <ChevronRight
              className="size-3.5 transition-transform group-open:rotate-90"
              aria-hidden
            />
          </summary>
          <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {film.slice(FILM_SHOWN).map((item) => (
              <FilmCard key={item.id} film={item} />
            ))}
          </ul>
        </details>
      ) : null}
      <div className="mt-2">
        <MoreLink href={suggestHref}>Suggest more film</MoreLink>
      </div>
    </section>
  );
}

/** No film yet: one quiet line asking for some, not an empty section. */
function AskForFilm({ name, href }: { name: string; href: string }) {
  return (
    <p className="text-muted-foreground text-sm">
      Have film of {name}?{" "}
      <Link
        href={href}
        prefetch={false}
        className="text-primary font-semibold hover:underline"
      >
        Suggest a link
      </Link>
    </p>
  );
}

/** Articles an editor tagged with the player, newest first. */
function Stories({ stories }: { stories: HomePost[] }) {
  if (stories.length === 0) return null;
  return (
    <section>
      <SectionHead title="Stories" />
      <ul className="divide-y border-t">
        {stories.map((post) => {
          const author = post.authors?.[0]?.name;
          return (
            <li key={post._id}>
              <article className="group relative grid grid-cols-[1fr_7rem] gap-4 py-4 sm:grid-cols-[1fr_10rem]">
                <div className="min-w-0">
                  <div className="kicker text-primary">
                    {postArchiveKicker(post)}
                  </div>
                  <h3 className="font-display mt-1 text-xl leading-tight font-bold group-hover:underline">
                    <Link
                      href={`/${post.slug}`}
                      prefetch={false}
                      className="after:absolute after:inset-0"
                    >
                      {post.title}
                    </Link>
                  </h3>
                  {post.excerpt ? (
                    <p className="text-muted-foreground mt-1 line-clamp-2 hidden text-sm sm:block">
                      {post.excerpt}
                    </p>
                  ) : null}
                  <p className="text-muted-foreground mt-2 text-xs">
                    {author}
                    {author && post.publishedAt ? " · " : null}
                    {post.publishedAt ? (
                      <time dateTime={post.publishedAt}>
                        {formatWireDate(post.publishedAt)}
                      </time>
                    ) : null}
                  </p>
                </div>
                <div className="aspect-[4/3] overflow-hidden rounded-md">
                  <CustomImage
                    image={
                      post.image as Parameters<typeof CustomImage>[0]["image"]
                    }
                    width={160}
                    height={120}
                    className="h-full w-full object-cover"
                    mode="cover"
                    sizes="160px"
                  />
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- Sidebar ----------

/** Both lists empty: one card with both tracker links, not two "No other…" cards. */
function QuietSideCard({ lists }: { lists: SideList[] }) {
  return (
    <section className="bg-card rounded-xl border px-5 pt-5 pb-4">
      <h2 className="font-display text-xl leading-tight font-extrabold">
        Around the portal
      </h2>
      <p className="text-muted-foreground mt-0.5 text-sm">
        {lists[0]?.description}
      </p>
      <ul className="text-muted-foreground mt-3 grid gap-1 text-sm">
        {lists.map((list) => (
          <li key={list.title}>{list.empty}</li>
        ))}
      </ul>
      <ul className="mt-3 grid gap-1.5 border-t pt-3">
        {lists.map((list) => (
          <li key={list.link.href}>
            <MoreLink href={list.link.href}>{list.link.label}</MoreLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SideListCard({ list }: { list: SideList }) {
  return (
    <section className="bg-card rounded-xl border px-5 pt-5 pb-4">
      <h2 className="font-display text-xl leading-tight font-extrabold">
        {list.title}
      </h2>
      <p className="text-muted-foreground mt-0.5 text-sm">{list.description}</p>
      {list.players.length === 0 ? (
        <p className="text-muted-foreground border-b py-3 text-sm">
          {list.empty}
        </p>
      ) : null}
      <ul className="mt-2">
        {list.players.map((player) => (
          <li key={player.id} className="border-b last:border-0">
            <Link
              href={player.path}
              prefetch={false}
              className="hover:bg-accent/30 flex items-center gap-3 py-2.5"
            >
              <span
                className="bg-secondary text-secondary-foreground flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                aria-hidden
              >
                {player.initials}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-display block truncate text-base leading-tight font-bold">
                  {player.name}
                </span>
                <span className="text-muted-foreground block truncate text-xs">
                  {player.line}
                </span>
              </span>
              <StatusPill
                status={player.status}
                label={player.statusLabel}
                className="h-5 px-1.5 text-[10px]"
              />
            </Link>
          </li>
        ))}
      </ul>
      <div className="pt-2">
        <MoreLink href={list.link.href}>{list.link.label}</MoreLink>
      </div>
    </section>
  );
}

// ---------- Page ----------

/**
 * A player's profile: the header band, portal status, journey, and offers,
 * with a sidebar of related moves. `wire` is the cycle of the player's latest
 * move and its tracker's current cycle, for the sidebar; null hides it.
 */
export function PlayerProfile({
  data,
  sidebar,
  stories = [],
  adSlot = null,
}: {
  data: PortalPlayerData;
  sidebar: { wire: PortalWireData; currentCycle: number } | null;
  /** Articles tagged with this player, newest first. */
  stories?: HomePost[];
  /** Sidebar sponsorship placement. Loads its own data. */
  adSlot?: ReactNode;
}) {
  const { doc } = data;
  const [primary] = sportsByActivity(doc);
  const latest = primary?.recruitments[0];
  const name = playerFullName(doc);
  const path = playerPath(doc);
  // A recruit's trail is the recruiting tracker; a transfer's runs through
  // the sport to its portal tracker.
  const breadcrumbs = [
    { name: "Home", path: "/" },
    ...(!primary
      ? []
      : isHighSchool(latest)
        ? [
            {
              name: "Recruiting",
              path: portalWirePath(primary.sportSlug, undefined, "high_school"),
            },
          ]
        : [
            {
              name: sportNavLabel(primary.sportSlug, primary.sportSlug),
              path: sportHubPath(primary.sportSlug),
            },
            {
              name: "Transfer Portal",
              path: portalWirePath(primary.sportSlug),
            },
          ]),
    { name, path },
  ];
  const lists =
    sidebar && primary && latest
      ? sideLists(sidebar.wire, doc, primary, latest, sidebar.currentCycle)
      : [];
  const quiet = lists.length > 1 && lists.every((list) => !list.players.length);

  return (
    <div className="pb-12">
      <JsonLdScript
        id={`player-${doc.id}`}
        data={playerJsonLd(data, path, breadcrumbs)}
      />
      <Band data={data} sport={primary} breadcrumbs={breadcrumbs} />
      <div className="max-w-site mx-auto px-4 lg:px-6">
        <div className="grid gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="grid min-w-0 grid-cols-1 content-start gap-8">
            {!primary ? (
              <p className="text-muted-foreground text-sm">
                No portal moves on record yet.
              </p>
            ) : (
              <>
                <Schools data={data} sport={primary} />
                <Film sport={primary} suggestHref={`${path}/film`} />
                <Journey data={data} sport={primary} />
                <Stories stories={stories} />
                {primary.film?.length ? null : (
                  <AskForFilm name={name} href={`${path}/film`} />
                )}
              </>
            )}
            <Note>
              Editor-maintained from Redshirt reporting. Redshirt does not
              publish star ratings or recruiting rankings.
            </Note>
          </div>
          {/* Down by the height of a section heading, so the first card lines up with the first card on the left. */}
          <aside className="grid min-w-0 grid-cols-1 content-start gap-6 lg:mt-9">
            {quiet ? (
              <QuietSideCard lists={lists} />
            ) : (
              lists
                .slice(0, 1)
                .map((list) => <SideListCard key={list.title} list={list} />)
            )}
            {quiet
              ? null
              : lists
                  .slice(1)
                  .map((list) => <SideListCard key={list.title} list={list} />)}
            {/*
              Last in the column: it streams in after the page paints (nothing
              when unsold), and nothing below it may move when it arrives.
            */}
            {adSlot}
          </aside>
        </div>
      </div>
    </div>
  );
}

export function PlayerProfileSkeleton() {
  return (
    <div className="pb-12" aria-busy>
      <div className="from-muted/60 to-background border-b bg-gradient-to-b">
        <div className="max-w-site mx-auto flex flex-col gap-4 px-4 py-5 lg:px-6">
          <div className="bg-muted h-3 w-48 animate-pulse rounded" />
          <div className={HEADER_GRID}>
            <div
              className={cn(
                "bg-muted animate-pulse rounded-xl [grid-area:photo] lg:rounded-2xl",
                HEADSHOT_SIZE,
              )}
            />
            <div className="bg-muted h-10 w-72 max-w-full animate-pulse rounded [grid-area:name] lg:h-14" />
            <div className="bg-muted h-12 w-64 max-w-full animate-pulse rounded [grid-area:facts] md:mt-4" />
          </div>
          <div className="bg-muted h-28 w-full animate-pulse rounded-xl" />
        </div>
      </div>
      <div className="max-w-site mx-auto grid gap-8 px-4 pt-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-6">
        <div className="bg-muted h-96 animate-pulse rounded-xl" />
        <div className="bg-muted h-64 animate-pulse rounded-xl" />
      </div>
    </div>
  );
}
