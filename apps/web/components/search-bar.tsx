"use client";

import { analytics } from "@redshirt-sports/analytics";
import {
  Autocomplete,
  AutocompleteClear,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  useAsyncOptions,
} from "@redshirt-sports/ui/components/autocomplete";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { SuggestionGroup } from "@/lib/search/suggestions";
import { toTextQuery } from "@/utils/search-term";

interface SearchBarProps {
  placeholder?: string;
  className?: string;
}

/**
 * Suggestions from `/api/search`. The route caches and rate limits, and keeps
 * the Sanity client and Postgres off the browser. A failed request shows no
 * suggestions; Enter still searches.
 */
async function fetchSuggestions(
  query: string,
  signal: AbortSignal,
): Promise<SuggestionGroup[]> {
  if (!toTextQuery(query)) return [];
  try {
    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      signal,
    });
    if (!response.ok) throw new Error(`Search failed: ${response.status}`);
    const { groups } = (await response.json()) as {
      groups?: SuggestionGroup[];
    };
    return groups ?? [];
  } catch (error) {
    if (signal.aborted) throw error;
    console.error("Search error:", error);
    return [];
  }
}

function searchHref(query: string) {
  return `/search?q=${encodeURIComponent(query)}`;
}

/** Suggests teams, players, writers, pages and stories; Enter searches for the text. */
export function SearchBar({
  placeholder = "Search...",
  className,
}: SearchBarProps) {
  const router = useRouter();
  const [text, setText] = useState("");
  const results = useAsyncOptions<SuggestionGroup>(
    (query, { signal }) => fetchSuggestions(query.trim(), signal),
    { debounce: 250, minLength: 1 },
  );
  const query = text.trim();

  function reset() {
    setText("");
    results.setQuery("");
  }

  let position = 0;

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => event.preventDefault()}
    >
      <Autocomplete
        value={text}
        onValueChange={(next, details) => {
          // Choosing a suggestion opens its page, so the field starts over.
          if (details.reason === "item-press") {
            reset();
            return;
          }
          setText(next);
          results.setQuery(next.trim() ? next : "");
        }}
        filter={false}
        status={results.status}
        onSubmit={(value) => {
          const trimmed = value.trim();
          if (!trimmed) return;
          analytics?.capture("search_performed", {
            search_query: trimmed,
            query_length: trimmed.length,
            source: "header",
          });
          router.push(searchHref(trimmed));
        }}
      >
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <AutocompleteInput
          type="search"
          aria-label="Search Redshirt Sports"
          placeholder={placeholder}
          className="pr-9 pl-9"
        />
        <AutocompleteClear className="absolute top-1/2 right-1.5 -translate-y-1/2" />
        <AutocompleteContent className="max-h-[min(36rem,80vh)] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto">
          <AutocompleteEmpty>
            {(state) =>
              state.loading
                ? "Searching…"
                : state.empty && query
                  ? `Nothing found for “${query}”`
                  : null
            }
          </AutocompleteEmpty>
          <AutocompleteList>
            {results.items.map((group) => (
              <AutocompleteGroup key={group.type}>
                <AutocompleteGroupLabel>{group.title}</AutocompleteGroupLabel>
                {group.items.map((item) => {
                  position += 1;
                  const itemPosition = position;
                  return (
                    <AutocompleteItem
                      key={`${item.type}:${item.id}`}
                      value={`${item.type}:${item.id}`}
                      label={item.label}
                      render={
                        <Link
                          href={item.href}
                          prefetch={false}
                          onClick={() =>
                            analytics?.capture("search_result_clicked", {
                              search_query: query,
                              result_type: item.type,
                              position: itemPosition,
                              href: item.href,
                              source: "header",
                            })
                          }
                        />
                      }
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="line-clamp-2 font-medium">
                          {item.label}
                        </span>
                        {item.detail ? (
                          <span className="truncate text-muted-foreground text-xs">
                            {item.detail}
                          </span>
                        ) : null}
                      </span>
                    </AutocompleteItem>
                  );
                })}
              </AutocompleteGroup>
            ))}
          </AutocompleteList>
          {query ? (
            <Link
              href={searchHref(query)}
              prefetch={false}
              className="flex items-center gap-3 border-t px-4 py-3 text-sm text-muted-foreground hover:bg-muted"
            >
              <Search className="size-4" aria-hidden />
              See all results for “{query}”
            </Link>
          ) : null}
        </AutocompleteContent>
      </Autocomplete>
    </form>
  );
}
