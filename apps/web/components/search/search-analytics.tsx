"use client";

import { analytics } from "@redshirt-sports/analytics";
import { type ReactNode, useEffect } from "react";

type SearchContext = {
  query: string;
  storyType: string;
  sort: string;
  page: number;
};

/**
 * Records each search and which result it led to. Zero-result searches are
 * the list of what search should learn next.
 */
export function SearchAnalytics({
  context,
  totalResults,
  children,
}: {
  context: SearchContext;
  totalResults: number;
  children: ReactNode;
}) {
  const { query, storyType, sort, page } = context;

  useEffect(() => {
    if (!query && !storyType) return;
    analytics?.capture("search_performed", {
      search_query: query,
      query_length: query.length,
      story_type: storyType || null,
      sort,
      page,
      total_results: totalResults,
      zero_results: totalResults === 0,
      source: "results_page",
    });
  }, [query, storyType, sort, page, totalResults]);

  return (
    <div
      onClick={(event) => {
        const link = (event.target as Element).closest<HTMLElement>(
          "[data-search-position]",
        );
        if (!link) return;
        analytics?.capture("search_result_clicked", {
          search_query: query,
          result_type: link.dataset.searchType ?? "article",
          position: Number(link.dataset.searchPosition),
          href: link.getAttribute("href"),
          source: "results_page",
        });
      }}
    >
      {children}
    </div>
  );
}
