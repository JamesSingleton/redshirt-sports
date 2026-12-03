import { postsSearchQuery } from "@redshirt-sports/sanity/queries";
import { NextResponse } from "next/server";

import { clientIp } from "@/lib/rankings-api-route";
import { sanityFetchPage } from "@/lib/sanity-fetch";
import { searchEntities } from "@/lib/search/search-entities";
import { buildSuggestions } from "@/lib/search/suggestions";
import { searchRatelimit } from "@/server/ratelimit";
import { normalizeSearchTerm, toTextQuery } from "@/utils/search-term";

const PUBLISHED = { perspective: "published", stega: false } as const;

/**
 * The header typeahead: teams, players, writers, pinned pages and stories
 * for what someone has typed so far. Published content only.
 */
export async function GET(request: Request) {
  const term = normalizeSearchTerm(
    new URL(request.url).searchParams.get("q") ?? undefined,
  );
  const textQuery = toTextQuery(term);
  if (!textQuery) return NextResponse.json({ groups: [] });

  // Fails open: a limiter outage shouldn't break search.
  const allowed = await searchRatelimit
    .limit(`search:${clientIp(request)}`)
    .then((result) => result.success)
    .catch((error: unknown) => {
      console.warn("Search rate limiter unavailable:", error);
      return true;
    });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many searches. Please try again shortly." },
      { status: 429 },
    );
  }

  const [entities, articles] = await Promise.all([
    searchEntities({ term, textQuery, ...PUBLISHED }),
    sanityFetchPage({
      query: postsSearchQuery,
      params: { q: textQuery },
      ...PUBLISHED,
    }),
  ]);

  return NextResponse.json(
    { groups: buildSuggestions(entities, articles.data) },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
      },
    },
  );
}
