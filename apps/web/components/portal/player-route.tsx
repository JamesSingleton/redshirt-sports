import { parsePlayerSlugId, playerPath } from "@redshirt-sports/db/portal";
import { redshirtPlayerKeys } from "@redshirt-sports/sanity/external-refs";
import { queryPlayerStories } from "@redshirt-sports/sanity/queries";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import type { HomePost } from "@/components/home/home-page-content";
import { LiveAdSlot } from "@/components/live-ad-slot";
import { FilmSubmitForm } from "@/components/portal/film-submit-form";
import {
  isHighSchool,
  playerFullName,
  playerPageDescription,
  playerPageTitle,
  playerSubpagePath,
  sportsByActivity,
  withoutHighSchool,
} from "@/components/portal/player-format";
import { PlayerProfile } from "@/components/portal/player-profile";
import {
  PlayerSchoolsPage,
  type PlayerSubpage,
  PlayerVisitsPage,
  subpageHasRows,
} from "@/components/portal/player-subpages";
import { getPageMetadata } from "@/lib/global-seo-settings";
import {
  getCachedPortalCycles,
  getCachedPortalPlayer,
  getCachedPortalWire,
  isPortalSport,
  portalIsPublic,
  recruitingIsPublic,
} from "@/lib/portal-data";
import { sanityFetchPage } from "@/lib/sanity-fetch";

export type PlayerParams = Promise<{ slugId: string }>;

/**
 * The published page for a URL segment, or null. Malformed ids never reach
 * the database.
 */
async function resolvePlayer(slugId: string) {
  const parsed = parsePlayerSlugId(slugId);
  if (!parsed) return null;
  const page = await getCachedPortalPlayer(parsed.id);
  if (!page) return null;
  if (page.kind === "redirect" || recruitingIsPublic()) {
    return { parsed, page };
  }
  // Recruiting isn't public yet: high school recruitments stay off the page,
  // and a player who is only a recruit isn't on the site.
  const data = withoutHighSchool(page.data);
  return data ? { parsed, page: { ...page, data } } : null;
}

export async function playerMetadata(params: PlayerParams): Promise<Metadata> {
  if (!portalIsPublic()) return {};
  const { slugId } = await params;
  const resolved = await resolvePlayer(slugId);
  if (resolved?.page.kind !== "player") return {};
  const { data } = resolved.page;
  return getPageMetadata({
    title: playerPageTitle(data.doc, sportsByActivity(data.doc)[0]),
    description: playerPageDescription(data),
    slug: playerPath(data.doc),
    // Entered-only players stay out of search until they commit somewhere.
    noIndex: !data.indexable,
  });
}

/**
 * The profile at the player's one address. Unknown ids 404; merged ids
 * and stale slugs move for good. The shell has streamed by now, so these are
 * a noindex 404 and an instant refresh; the proxy turns them into real 404
 * and 301 responses.
 */
export async function PlayerRoute({ params }: { params: PlayerParams }) {
  const { slugId } = await params;
  const resolved = await resolvePlayer(slugId);
  if (!resolved) notFound();
  const { parsed, page } = resolved;
  if (page.kind === "redirect") permanentRedirect(playerPath(page));
  const { data } = page;
  if (parsed.slug !== data.doc.slug) {
    permanentRedirect(playerPath(data.doc));
  }

  const sports = data.doc.sports.filter((sport) =>
    isPortalSport(sport.sportSlug),
  );
  // The sidebar reads the cycle's wire, which the tracker has already cached,
  // and links to the tracker at its bare URL when the cycle is current.
  const [primary] = sportsByActivity(data.doc);
  const latest = primary?.recruitments[0];
  // The sidebar's lists come from the transfer tracker; a high school
  // recruit has none until the recruiting tracker exists.
  const tracked =
    primary &&
    latest &&
    isPortalSport(primary.sportSlug) &&
    !isHighSchool(latest);
  const [sidebar, storiesResponse] = await Promise.all([
    tracked
      ? Promise.all([
          getCachedPortalWire(primary.sportSlug, latest.cycleYear),
          getCachedPortalCycles(primary.sportSlug),
        ]).then(([wire, cycles]) =>
          wire ? { wire, currentCycle: cycles.current } : null,
        )
      : null,
    // Articles an editor tagged with this player, or a player merged into them.
    sanityFetchPage({
      query: queryPlayerStories,
      params: { keys: redshirtPlayerKeys([data.doc.id, ...data.mergedIds]) },
      perspective: "published",
      stega: false,
    }),
  ]);
  const stories = (storiesResponse.data ?? []) as HomePost[];
  return (
    <PlayerProfile
      data={data}
      sidebar={sidebar}
      stories={stories}
      adSlot={
        <LiveAdSlot
          placement="player-sidebar"
          sportSlugs={sports.map((sport) => sport.sportSlug)}
          fetchOptions={{ perspective: "published", stega: false }}
          className="w-full max-w-[300px]"
        />
      }
    />
  );
}

const SUBPAGE_TITLES: Record<PlayerSubpage, string> = {
  schools: "Schools & Offers",
  visits: "Visits",
};

export async function playerSubpageMetadata(
  params: PlayerParams,
  page: PlayerSubpage,
): Promise<Metadata> {
  if (!portalIsPublic()) return {};
  const { slugId } = await params;
  const resolved = await resolvePlayer(slugId);
  if (resolved?.page.kind !== "player") return {};
  const { data } = resolved.page;
  const name = playerFullName(data.doc);
  return getPageMetadata({
    title: `${name} ${SUBPAGE_TITLES[page]}`,
    description:
      page === "schools"
        ? `Every school reported to have offered, contacted, or hosted ${name}.`
        : `Every official, unofficial, and coach visit reported for ${name}.`,
    slug: playerSubpagePath(data.doc, page),
    noIndex: !data.indexable || !subpageHasRows(data, page),
  });
}

/**
 * `/players/<slug>-<id>/schools` and `/visits`: the same checks as the
 * profile, keeping the suffix on a redirect. A page with nothing to list 404s.
 */
export async function PlayerSubpageRoute({
  params,
  page,
}: {
  params: PlayerParams;
  page: PlayerSubpage;
}) {
  const { slugId } = await params;
  const resolved = await resolvePlayer(slugId);
  if (!resolved) notFound();
  const { parsed, page: published } = resolved;
  if (published.kind === "redirect") {
    permanentRedirect(playerSubpagePath(published, page));
  }
  const { data } = published;
  if (parsed.slug !== data.doc.slug) {
    permanentRedirect(playerSubpagePath(data.doc, page));
  }
  if (!subpageHasRows(data, page)) notFound();
  return page === "schools" ? (
    <PlayerSchoolsPage data={data} />
  ) : (
    <PlayerVisitsPage data={data} />
  );
}

export async function playerFilmFormMetadata(
  params: PlayerParams,
): Promise<Metadata> {
  if (!portalIsPublic()) return {};
  const { slugId } = await params;
  const resolved = await resolvePlayer(slugId);
  if (resolved?.page.kind !== "player") return {};
  const name = playerFullName(resolved.page.data.doc);
  return getPageMetadata({
    title: `Suggest Film of ${name}`,
    description: `Send Redshirt Sports a link to ${name}'s highlights or game film. An editor checks every link.`,
    slug: `${playerPath(resolved.page.data.doc)}/film`,
    // A form, not a page anyone searches for.
    noIndex: true,
  });
}

/** `/players/<slug>-<id>/film`: the "suggest film" form, under the same checks as the profile. */
export async function PlayerFilmFormRoute({
  params,
}: {
  params: PlayerParams;
}) {
  const { slugId } = await params;
  const resolved = await resolvePlayer(slugId);
  if (!resolved) notFound();
  const { parsed, page } = resolved;
  if (page.kind === "redirect") permanentRedirect(`${playerPath(page)}/film`);
  const { doc } = page.data;
  if (parsed.slug !== doc.slug) permanentRedirect(`${playerPath(doc)}/film`);
  const name = playerFullName(doc);
  return (
    <div className="max-w-site mx-auto px-4 pt-6 pb-12 lg:px-6">
      <div className="max-w-2xl">
        <nav
          className="text-muted-foreground flex items-center gap-1 text-xs"
          aria-label="Breadcrumb"
        >
          <Link
            href={playerPath(doc)}
            className="hover:text-foreground"
            prefetch={false}
          >
            {name}
          </Link>
          <span aria-hidden>›</span>
          <span className="text-foreground" aria-current="page">
            Suggest film
          </span>
        </nav>
        <h1 className="font-display mt-3 text-[2.1rem] leading-[1.08] font-extrabold sm:text-[2.6rem]">
          Suggest film of {name}
        </h1>
        <p className="text-muted-foreground mt-3 mb-8 text-sm">
          Highlights or a full game on Hudl, YouTube, or another video site. We
          link to it; we don&apos;t copy or host it. An editor watches every
          link before it appears on {name}&apos;s page.
        </p>
        <FilmSubmitForm playerId={doc.id} playerName={name} />
      </div>
    </div>
  );
}
