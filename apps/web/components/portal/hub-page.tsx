import { playerPath } from "@redshirt-sports/db/portal";
import type { DynamicFetchOptions } from "@redshirt-sports/sanity/live";
import { queryPortalNews } from "@redshirt-sports/sanity/queries";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@redshirt-sports/ui/components/tabs";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import type { HomePost } from "@/components/home/home-page-content";
import { JsonLdScript } from "@/components/json-ld";
import { NewsArchiveRiver } from "@/components/news/news-archive-river";
import PaginationControls from "@/components/pagination-controls";
import { ClassChip, SchoolMark, StatusPill } from "@/components/portal/marks";
import {
  formatClass,
  formatSize,
  formatWireDate,
  playerName,
  portalSportLabel,
  schoolView,
} from "@/components/portal/wire-format";
import { RelativeTime } from "@/components/relative-time";
import CustomImage from "@/components/sanity-image";
import { perPage } from "@/lib/constants";
import { IMAGE_SIZES } from "@/lib/image-sizes";
import { postArchiveKicker } from "@/lib/news-archive";
import { buildIndexedPageJsonLd } from "@/lib/page-json-ld";
import { portalWirePath } from "@/lib/portal-data";
import {
  getPortalHubData,
  type HubMove,
  type HubSport,
} from "@/lib/portal-hub";
import { sanityFetchPage } from "@/lib/sanity-fetch";

export const PORTAL_HUB_PATH = "/transfer-portal";
export const PORTAL_HUB_TITLE =
  "College Transfer Portal: News and Latest Moves";
export const PORTAL_HUB_DESCRIPTION =
  "Transfer portal news and the latest entries, commitments, and withdrawals across college football and men's and women's basketball.";

type SanityImage = Parameters<typeof CustomImage>[0]["image"];

/** Short enough for three tabs in a 300px rail. */
const SPORT_TAB_LABELS: Record<string, string> = {
  football: "Football",
  "mens-basketball": "Men's BB",
  "womens-basketball": "Women's BB",
};

const railTitle =
  "font-display flex items-center justify-between gap-2 border-b-2 border-foreground pb-2 text-lg leading-tight font-extrabold uppercase tracking-wide";

/**
 * The page's columns. Phones stack the featured stories, the trackers, the
 * wire, then the story list. Laptops put the trackers and wire in a right
 * rail; wide screens give the wire its own left rail.
 */
const HUB_GRID = cn(
  "grid gap-8",
  "[grid-template-areas:'top'_'trackers'_'wire'_'river']",
  "lg:grid-cols-[minmax(0,1fr)_320px] lg:[grid-template-areas:'top_trackers'_'river_wire']",
  "xl:grid-cols-[280px_minmax(0,1fr)_300px] xl:grid-rows-[auto_1fr] xl:[grid-template-areas:'wire_top_trackers'_'wire_river_trackers']",
);

/**
 * Before any portal story is published: the wire takes the middle, beside
 * the trackers, instead of rails around an empty column.
 */
const WIRE_FIRST_GRID = cn(
  "grid gap-8",
  "[grid-template-areas:'wire'_'trackers']",
  "lg:grid-cols-[minmax(0,1fr)_320px] lg:[grid-template-areas:'wire_trackers']",
  "xl:grid-cols-[minmax(0,1fr)_340px]",
);

// ---------- Stories ----------

function Byline({ post }: { post: HomePost }) {
  const name = post.authors?.[0]?.name;
  if (!name && !post.publishedAt) return null;
  return (
    <p className="text-muted-foreground mt-1.5 text-sm">
      {name}
      {name && post.publishedAt ? " · " : null}
      {post.publishedAt ? <RelativeTime dateString={post.publishedAt} /> : null}
    </p>
  );
}

function LeadStory({ post }: { post: HomePost }) {
  return (
    <article className="group min-w-0">
      <Link
        href={`/${post.slug}`}
        prefetch={false}
        className="relative block aspect-[16/9] overflow-hidden rounded-xl"
      >
        <CustomImage
          image={post.image as SanityImage}
          width={1200}
          height={675}
          className="h-full w-full object-cover object-top"
          priority
          mode="cover"
          sizes={IMAGE_SIZES.homeHero}
        />
      </Link>
      <div className="kicker text-primary mt-3">{postArchiveKicker(post)}</div>
      <h2 className="font-display text-headline lg:text-headline-lg mt-1 font-extrabold decoration-4 underline-offset-4 group-hover:underline">
        <Link href={`/${post.slug}`} prefetch={false}>
          {post.title}
        </Link>
      </h2>
      {post.excerpt ? (
        <p className="text-muted-foreground mt-2 line-clamp-2 max-w-2xl">
          {post.excerpt}
        </p>
      ) : null}
      <Byline post={post} />
    </article>
  );
}

function SecondaryStory({ post }: { post: HomePost }) {
  return (
    <article className="group min-w-0">
      <Link
        href={`/${post.slug}`}
        prefetch={false}
        className="relative block aspect-[16/9] overflow-hidden rounded-lg"
      >
        <CustomImage
          image={post.image as SanityImage}
          width={640}
          height={360}
          className="h-full w-full object-cover"
          mode="cover"
          sizes="(max-width: 640px) 100vw, (max-width: 1280px) 33vw, 22vw"
        />
      </Link>
      <div className="kicker text-primary mt-2">{postArchiveKicker(post)}</div>
      <h3 className="font-display mt-1 text-lg leading-tight font-bold group-hover:underline">
        <Link href={`/${post.slug}`} prefetch={false}>
          {post.title}
        </Link>
      </h3>
      <Byline post={post} />
    </article>
  );
}

// ---------- The wire ----------

/** "Montana", "Montana → Boise State", or "Montana, returning". */
function moveSummary(move: HubMove) {
  const { row, wire } = move;
  const from = schoolView(wire, row.origin);
  const to = schoolView(wire, row.destination);
  if (row.status === "withdrawn") {
    return `, returning to ${from?.name ?? "previous school"}`;
  }
  return `, ${from?.name ?? "undisclosed"} to ${to?.name ?? "undecided"}`;
}

/** One move on the wire: status and date, the player, then the schools. */
function WireItem({ move }: { move: HubMove }) {
  const { row, wire } = move;
  const from = schoolView(wire, row.origin);
  const to = schoolView(wire, row.destination);
  const withdrew = row.status === "withdrawn";
  const size = formatSize(row);
  const playerClass = formatClass(row.classAtEntry);
  return (
    <li className="flex flex-col gap-2 border-b py-3 last:border-0">
      <div className="flex items-center gap-2">
        <StatusPill status={row.status} className="h-5 px-2 text-[10px]" />
        <time
          dateTime={row.occurredAt}
          className="text-muted-foreground tabular text-xs"
        >
          {formatWireDate(row.occurredAt, true)}
        </time>
        <span className="text-muted-foreground ml-auto text-[11px] font-semibold tracking-wide uppercase">
          {portalSportLabel(move.sport)}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Link
            href={playerPath({ id: row.playerId, slug: row.slug })}
            prefetch={false}
            className="font-display block truncate text-base leading-tight font-bold hover:underline"
          >
            {playerName(row)}
          </Link>
          <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs">
            {row.position ? (
              <b className="text-foreground font-semibold">{row.position}</b>
            ) : null}
            {size ? <span className="tabular">{size}</span> : null}
            {playerClass ? <ClassChip code={playerClass} /> : null}
          </div>
          <span className="sr-only">{moveSummary(move)}</span>
        </div>
        <span className="flex shrink-0 items-center gap-1" aria-hidden>
          <SchoolMark view={from} faded={!withdrew} className="size-7" />
          <ChevronRight className="text-muted-foreground size-3 shrink-0" />
          <SchoolMark view={withdrew ? from : to} className="size-7" />
        </span>
      </div>
    </li>
  );
}

function PortalWire({
  moves,
  sports,
  featured = false,
}: {
  moves: HubMove[];
  sports: HubSport[];
  /** The page's main column, before any portal story is published. */
  featured?: boolean;
}) {
  return (
    <section aria-labelledby="portal-wire" className="min-w-0 [grid-area:wire]">
      <h2 id="portal-wire" className={railTitle}>
        Portal wire
      </h2>
      {moves.length ? (
        // Phones and laptops show the newest five; the wide left rail, all.
        // As a rail, phones and laptops show the newest five; the wide left
        // rail shows all. Featured, every move, two to a row.
        <ul
          className={
            featured
              ? "sm:grid sm:grid-cols-2 sm:gap-x-8"
              : "max-xl:[&>li:nth-child(n+6)]:hidden"
          }
        >
          {moves.map((move) => (
            <WireItem
              key={`${move.sport}-${move.row.recruitmentId}`}
              move={move}
            />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground py-3 text-sm">
          No moves reported yet this cycle.
        </p>
      )}
      {sports.length ? (
        <ul
          className={cn(
            "mt-2 flex flex-col gap-1 border-t pt-3",
            featured && "sm:flex-row sm:flex-wrap sm:gap-x-6",
          )}
        >
          {sports.map((sport) => (
            <li key={sport.sport}>
              <Link
                href={portalWirePath(sport.sport)}
                prefetch={false}
                className="text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
              >
                Every {portalSportLabel(sport.sport).toLowerCase()} move
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

// ---------- Trackers ----------

function TrackerPlayer({ move, rank }: { move: HubMove; rank: number }) {
  const { row, wire } = move;
  const from = schoolView(wire, row.origin);
  const to = schoolView(wire, row.destination);
  const withdrew = row.status === "withdrawn";
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="text-muted-foreground font-display tabular w-5 shrink-0 text-sm font-bold">
        {String(rank).padStart(2, "0")}
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={playerPath({ id: row.playerId, slug: row.slug })}
          prefetch={false}
          className="block truncate text-sm leading-tight font-semibold hover:underline"
        >
          {playerName(row)}
        </Link>
        <span className="text-muted-foreground text-xs">
          {row.position ?? "—"}
        </span>
        <span className="sr-only">{moveSummary(move)}</span>
      </div>
      <span className="flex shrink-0 items-center gap-1" aria-hidden>
        <SchoolMark view={from} faded={!withdrew} className="size-6" />
        <ChevronRight className="text-muted-foreground size-3 shrink-0" />
        <SchoolMark view={withdrew ? from : to} className="size-6" />
      </span>
    </li>
  );
}

function TrackerPanel({ sport }: { sport: HubSport }) {
  const label = portalSportLabel(sport.sport);
  const { counts } = sport;
  // Announced players aren't in yet, as on the tracker's own scoreboard.
  const stats: [string, number, string][] = [
    ["Entered", counts.all - counts.announced, "bg-foreground/70"],
    ["Committed", counts.committed, "bg-new"],
    ["In portal", counts.entered, "bg-up"],
    ["Withdrawn", counts.withdrawn, "bg-muted-foreground/60"],
  ];
  return (
    <div className="flex flex-col">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border">
        {stats.map(([name, value, dot]) => (
          <div key={name} className="bg-card px-3 py-2">
            <dt className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
              <span className={cn("size-1.5 rounded-full", dot)} aria-hidden />
              {name}
            </dt>
            <dd className="font-display tabular text-2xl leading-tight font-extrabold">
              {value.toLocaleString("en-US")}
            </dd>
          </div>
        ))}
      </dl>
      {counts.announced > 0 ? (
        <p className="text-muted-foreground mt-2 text-xs">
          Plus{" "}
          <b className="text-amber-700 dark:text-amber-400">
            {counts.announced.toLocaleString("en-US")} announced
          </b>{" "}
          who aren&apos;t in yet.
        </p>
      ) : null}
      <h3 className="text-muted-foreground mt-4 text-[11px] font-semibold tracking-wide uppercase">
        Latest moves
      </h3>
      {sport.latest.length ? (
        <ol className="divide-y">
          {sport.latest.map((move, index) => (
            <TrackerPlayer
              key={move.row.recruitmentId}
              move={move}
              rank={index + 1}
            />
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground py-2 text-sm">Nothing yet.</p>
      )}
      <Link
        href={portalWirePath(sport.sport)}
        prefetch={false}
        className="bg-primary text-primary-foreground mt-3 inline-flex items-center justify-center gap-1 rounded-md px-3 py-2 text-sm font-semibold hover:opacity-90"
      >
        {sport.cycleYear} {label} tracker
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

function Trackers({ sports }: { sports: HubSport[] }) {
  const [first] = sports;
  if (!first) return null;
  return (
    <section
      aria-labelledby="portal-trackers"
      // Wide screens keep it in view beside the stories.
      className="min-w-0 [grid-area:trackers] xl:sticky xl:top-20 xl:self-start"
    >
      <h2 id="portal-trackers" className={railTitle}>
        Trackers
        <span className="text-muted-foreground font-sans text-xs font-semibold tracking-normal normal-case">
          {first.cycleYear} cycle
        </span>
      </h2>
      <Tabs defaultValue={first.sport} className="mt-3 gap-3">
        <TabsList className="w-full" aria-label="Sport">
          {sports.map((sport) => (
            <TabsTab key={sport.sport} value={sport.sport}>
              {SPORT_TAB_LABELS[sport.sport] ?? portalSportLabel(sport.sport)}
            </TabsTab>
          ))}
        </TabsList>
        {sports.map((sport) => (
          <TabsPanel key={sport.sport} value={sport.sport}>
            <TrackerPanel sport={sport} />
          </TabsPanel>
        ))}
      </Tabs>
    </section>
  );
}

// ---------- The page ----------

/**
 * The transfer portal front page. Featured portal stories in the middle,
 * flanked by the wire (every sport's latest moves) and each sport's tracker,
 * with the Transfer Portal beat's stories below (`?page=n`).
 */
export async function PortalHub({
  pageIndex,
  perspective,
  stega,
}: { pageIndex: number } & DynamicFetchOptions) {
  const from = (pageIndex - 1) * perPage;
  const [hub, newsResponse] = await Promise.all([
    getPortalHubData(),
    sanityFetchPage({
      query: queryPortalNews,
      params: { from, to: from + perPage },
      perspective,
      stega,
    }),
  ]);
  const news = newsResponse.data as {
    posts?: HomePost[];
    totalPosts?: number;
  } | null;
  const posts = news?.posts ?? [];
  const totalPosts = news?.totalPosts ?? posts.length;
  const totalPages = Math.ceil(totalPosts / perPage);
  // Past the last page of stories isn't a page.
  if (pageIndex > 1 && posts.length === 0) notFound();
  const hasStories = posts.length > 0;

  // Page 1 features its three newest stories; later pages are the list alone.
  const featured = pageIndex === 1 ? posts.slice(0, 3) : [];
  const [lead, ...secondary] = featured;
  const rest = posts.slice(featured.length);

  return (
    <div className="max-w-site mx-auto px-4 pb-12 lg:px-6">
      <JsonLdScript
        id="portal-hub"
        data={buildIndexedPageJsonLd({
          pageType: "CollectionPage",
          name: PORTAL_HUB_TITLE,
          description: PORTAL_HUB_DESCRIPTION,
          path:
            pageIndex > 1
              ? `${PORTAL_HUB_PATH}?page=${pageIndex}`
              : PORTAL_HUB_PATH,
          breadcrumbs: [
            { name: "Home", path: "/" },
            { name: "Transfer Portal", path: PORTAL_HUB_PATH },
          ],
          items: posts.map((post) => ({
            name: post.title,
            path: `/${post.slug}`,
          })),
        })}
      />
      <header className="border-b py-5">
        <div className="kicker text-primary">College sports</div>
        <h1 className="font-display mt-1 text-[2.1rem] leading-[1.08] font-extrabold sm:text-[2.6rem]">
          Transfer Portal
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm sm:text-base">
          Who&apos;s in, who&apos;s committed, and who&apos;s staying put, with
          Redshirt reporting on the moves that matter.
        </p>
      </header>

      {hasStories ? (
        <div className={cn(HUB_GRID, "pt-6")}>
          {lead ? (
            <section
              aria-label="Featured stories"
              className="flex min-w-0 flex-col gap-6 [grid-area:top]"
            >
              <LeadStory post={lead} />
              {secondary.length ? (
                <div className="grid gap-6 border-t pt-6 sm:grid-cols-2">
                  {secondary.map((post) => (
                    <SecondaryStory key={post._id} post={post} />
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          <Trackers sports={hub.sports} />
          <PortalWire moves={hub.moves} sports={hub.sports} />

          {/* Every story already featured: no list to head. Past page 1,
              nothing is featured, so there is always a list. */}
          {rest.length ? (
            <section
              aria-labelledby="portal-stories"
              className="min-w-0 [grid-area:river]"
            >
              <h2 id="portal-stories" className={railTitle}>
                Portal stories
              </h2>
              <div className="mt-2">
                <NewsArchiveRiver
                  posts={rest}
                  pageIndex={pageIndex}
                  totalPosts={totalPosts}
                  totalPages={totalPages}
                  showSportLabels
                  showLead={false}
                />
                {totalPages > 1 ? (
                  <nav aria-label="Pagination" className="pt-6">
                    <PaginationControls totalPosts={totalPosts} />
                  </nav>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className={cn(WIRE_FIRST_GRID, "pt-6")}>
          <PortalWire moves={hub.moves} sports={hub.sports} featured />
          <Trackers sports={hub.sports} />
        </div>
      )}
    </div>
  );
}

/** Same columns and blocks as the page, so nothing moves when it arrives. */
export function PortalHubSkeleton() {
  const block = "bg-muted animate-pulse rounded";
  return (
    <div className="max-w-site mx-auto px-4 pb-12 lg:px-6" aria-busy>
      <div className="border-b py-5">
        <div className={cn(block, "h-4 w-28")} />
        <div className={cn(block, "mt-1 h-[2.27rem] w-64 sm:h-[2.8rem]")} />
        <div className={cn(block, "mt-2 h-10 w-full max-w-2xl sm:h-6")} />
      </div>
      <div className={cn(HUB_GRID, "pt-6")}>
        <div className="flex min-w-0 flex-col gap-6 [grid-area:top]">
          <div className={cn(block, "aspect-[16/9] w-full rounded-xl")} />
          <div className={cn(block, "h-28 w-full")} />
          <div className="grid gap-6 border-t pt-6 sm:grid-cols-2">
            <div className={cn(block, "aspect-[16/9] w-full rounded-lg")} />
            <div className={cn(block, "aspect-[16/9] w-full rounded-lg")} />
          </div>
        </div>
        {/* Measured: the trackers with eight players; the wire with five
            moves, or ten in the wide left rail. */}
        <div className={cn(block, "h-[49.5rem] w-full [grid-area:trackers]")} />
        <div
          className={cn(
            block,
            "h-[36rem] w-full self-start [grid-area:wire] xl:h-[64.5rem]",
          )}
        />
        <div className={cn(block, "h-96 w-full [grid-area:river]")} />
      </div>
    </div>
  );
}
