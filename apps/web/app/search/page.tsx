import {
  type DynamicFetchOptions,
  getDynamicFetchOptions,
} from "@redshirt-sports/sanity/live";
import {
  searchNewestQuery,
  searchQuery,
} from "@redshirt-sports/sanity/queries";
import {
  isStoryType,
  type StoryType,
  storyTypeTitle,
} from "@redshirt-sports/sanity/story-types";
import { Button } from "@redshirt-sports/ui/components/button";
import { Input } from "@redshirt-sports/ui/components/input";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import PaginationControls from "@/components/pagination-controls";
import { SearchAnalytics } from "@/components/search/search-analytics";
import { SearchEntitySections } from "@/components/search/search-entity-sections";
import {
  type SearchResult,
  SearchResultRow,
} from "@/components/search/search-result-row";
import { perPage } from "@/lib/constants";
import { draftAwareSearchParamsPage } from "@/lib/draft-cache";
import { getPageMetadata } from "@/lib/global-seo-settings";
import { searchPageMetaDescription } from "@/lib/page-meta-descriptions";
import { sanityFetchPage } from "@/lib/sanity-fetch";
import {
  NO_ENTITIES,
  type SearchEntities,
  searchEntities,
} from "@/lib/search/search-entities";
import { rankSearchResults } from "@/utils/search-rank";
import {
  MAX_SEARCH_LENGTH,
  normalizeSearchTerm,
  storyTypeForTerm,
  toTextQuery,
} from "@/utils/search-term";
import { validatePageIndex } from "@/utils/validate-page-index";

export async function generateMetadata(): Promise<Metadata> {
  const { perspective } = await getDynamicFetchOptions();
  return getPageMetadata(
    {
      title: "Search Results",
      description: searchPageMetaDescription(),
      slug: "/search",
      noIndex: true,
    },
    perspective,
  );
}

/** Formats offered as filters, most searched first. */
const FILTER_STORY_TYPES: StoryType[] = [
  "news",
  "game-preview",
  "game-recap",
  "analysis",
  "feature",
  "opinion",
];

type Sort = "relevance" | "newest";

/**
 * `type=all` turns the format filter off, including the one a format word
 * implies, so "previews" can still be searched as plain text.
 */
type TypeParam = StoryType | "all" | undefined;

type SearchParams = { [key: string]: string | string[] | undefined };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return draftAwareSearchParamsPage(
    searchParams,
    null,
    async (resolved, options) => {
      const typeParam = first(resolved.type);
      return renderSearchPage({
        term: normalizeSearchTerm(resolved.q),
        typeParam:
          typeParam === "all" || isStoryType(typeParam) ? typeParam : undefined,
        sort: first(resolved.sort) === "newest" ? "newest" : "relevance",
        pageIndex: validatePageIndex(first(resolved.page)),
        perspective: options.perspective,
        stega: options.stega,
      });
    },
  );
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function searchHref(term: string, typeParam: TypeParam, sort: Sort) {
  const params = new URLSearchParams();
  if (term) params.set("q", term);
  if (typeParam) params.set("type", typeParam);
  if (sort === "newest") params.set("sort", sort);
  const query = params.toString();
  return query ? `/search?${query}` : "/search";
}

async function fetchResults({
  textQuery,
  storyType,
  sort,
  pageIndex,
  perspective,
  stega,
}: DynamicFetchOptions & {
  textQuery: string;
  storyType: string;
  sort: Sort;
  pageIndex: number;
}): Promise<{ posts: SearchResult[]; totalPosts: number; pages: number }> {
  const params = { q: textQuery, storyType };

  if (sort === "newest") {
    const { data } = await sanityFetchPage({
      query: searchNewestQuery,
      params: {
        ...params,
        from: (pageIndex - 1) * perPage,
        to: pageIndex * perPage,
      },
      perspective,
      stega,
    });
    return {
      posts: data.posts,
      totalPosts: data.totalPosts,
      pages: Math.ceil(data.totalPosts / perPage),
    };
  }

  // Relevance: the best matches come back at once and are reranked with
  // recency here, so paging happens over the reranked list.
  const { data } = await sanityFetchPage({
    query: searchQuery,
    params,
    perspective,
    stega,
  });
  const ranked = rankSearchResults(data.posts);
  return {
    posts: ranked.slice((pageIndex - 1) * perPage, pageIndex * perPage),
    totalPosts: data.totalPosts,
    pages: Math.ceil(ranked.length / perPage),
  };
}

async function renderSearchPage({
  term,
  typeParam,
  sort,
  pageIndex,
  perspective,
  stega,
}: DynamicFetchOptions & {
  term: string;
  typeParam: TypeParam;
  sort: Sort;
  pageIndex: number;
}) {
  // A search that is only a format word ("previews") lists that format.
  const impliedType = typeParam ? undefined : storyTypeForTerm(term);
  const storyType = typeParam === "all" ? "" : (typeParam ?? impliedType ?? "");
  const textQuery = impliedType ? "" : toTextQuery(term);
  const hasSearch = Boolean(textQuery || storyType);

  // Teams, players and pages show above the first page of an unfiltered search.
  const showEntities = Boolean(textQuery) && !storyType && pageIndex === 1;

  const [results, entities] = await Promise.all([
    hasSearch
      ? fetchResults({
          textQuery,
          storyType,
          sort,
          pageIndex,
          perspective,
          stega,
        })
      : { posts: [], totalPosts: 0, pages: 0 },
    showEntities
      ? searchEntities({ term, textQuery, perspective, stega })
      : NO_ENTITIES,
  ]);
  const entityCount = countEntities(entities);

  const activeType = storyType as StoryType | "";
  const filterType = (type: StoryType | "") =>
    type === "" ? (impliedType ? "all" : undefined) : type;

  return (
    <SearchAnalytics
      context={{ query: term, storyType, sort, page: pageIndex }}
      totalResults={results.totalPosts + entityCount}
    >
      <section className="container pt-12 pb-6">
        <h1 className="font-bold text-3xl tracking-tight sm:text-4xl">
          Search
        </h1>
        <form
          action="/search"
          role="search"
          className="mt-6 flex max-w-2xl gap-2"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              name="q"
              defaultValue={term}
              maxLength={MAX_SEARCH_LENGTH}
              aria-label="Search Redshirt Sports"
              placeholder="Teams, players, writers, stories…"
              className="pl-9"
            />
          </div>
          {sort === "newest" ? (
            <input type="hidden" name="sort" value="newest" />
          ) : null}
          <Button type="submit">Search</Button>
        </form>
      </section>

      <section className="container pb-12 sm:pb-16 lg:pb-20 xl:pb-24">
        {entityCount > 0 ? <SearchEntitySections entities={entities} /> : null}
        {hasSearch ? (
          <>
            {entityCount > 0 ? (
              <h2 className="kicker mb-3 text-muted-foreground">Stories</h2>
            ) : null}
            <nav
              aria-label="Filter results"
              className="flex flex-wrap items-center gap-2 border-b pb-4"
            >
              {(["", ...FILTER_STORY_TYPES] as const).map((type) => (
                <Link
                  key={type || "all"}
                  href={searchHref(term, filterType(type), sort)}
                  aria-current={activeType === type ? "true" : undefined}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm",
                    activeType === type
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-muted",
                  )}
                >
                  {type ? storyTypeTitle(type) : "All"}
                </Link>
              ))}
            </nav>
            <div className="mt-4 flex items-center justify-between gap-4">
              <p className="text-muted-foreground text-sm" aria-live="polite">
                {resultSummary(results.totalPosts, term, impliedType)}
              </p>
              {results.totalPosts > 1 ? (
                <div className="flex shrink-0 gap-3 whitespace-nowrap text-sm">
                  <span className="text-muted-foreground">Sort:</span>
                  {(["relevance", "newest"] as const).map((option) => (
                    <Link
                      key={option}
                      href={searchHref(term, typeParam, option)}
                      aria-current={sort === option ? "true" : undefined}
                      className={
                        sort === option
                          ? "font-semibold"
                          : "text-muted-foreground hover:underline"
                      }
                    >
                      {option === "relevance" ? "Best match" : "Newest"}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {results.posts.length > 0 ? (
          <ol className="divide-y">
            {results.posts.map((post, index) => (
              <SearchResultRow
                key={post._id}
                result={post}
                position={(pageIndex - 1) * perPage + index + 1}
              />
            ))}
          </ol>
        ) : hasSearch && entityCount > 0 ? (
          <p className="mt-6 text-muted-foreground">No stories found.</p>
        ) : hasSearch ? (
          <NoResults term={term} filtered={Boolean(storyType)} sort={sort} />
        ) : (
          <p className="text-lg text-muted-foreground">
            Search for teams, players, writers and stories.
          </p>
        )}

        {results.pages > 1 ? (
          <PaginationControls totalPosts={results.pages * perPage} />
        ) : null}
      </section>
    </SearchAnalytics>
  );
}

function countEntities({ shortcuts, teams, players, people }: SearchEntities) {
  return shortcuts.length + teams.length + players.length + people.length;
}

function resultSummary(
  total: number,
  term: string,
  impliedType: StoryType | undefined,
) {
  const count = `${total.toLocaleString()} ${total === 1 ? "story" : "stories"}`;
  if (impliedType) return `${count} · ${storyTypeTitle(impliedType)}`;
  return term ? `${count} for “${term}”` : count;
}

function NoResults({
  term,
  filtered,
  sort,
}: {
  term: string;
  filtered: boolean;
  sort: Sort;
}) {
  return (
    <div className="mt-10 max-w-2xl">
      <h2 className="font-bold text-2xl">No stories found.</h2>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-muted-foreground">
        {filtered ? (
          <li>
            <Link
              href={searchHref(term, "all", sort)}
              className="text-primary underline"
            >
              Search every type of story
            </Link>
          </li>
        ) : null}
        <li>Check the spelling, or try fewer words.</li>
        <li>
          Try a school&apos;s full name, short name or abbreviation (“ETSU”).
        </li>
        <li>
          Or browse the{" "}
          <Link href="/college/news" className="text-primary underline">
            latest college news
          </Link>
          .
        </li>
      </ul>
    </div>
  );
}
