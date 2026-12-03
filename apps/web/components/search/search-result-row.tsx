import { storyTypeTitle } from "@redshirt-sports/sanity/story-types";
import Link from "next/link";

import { ArchivePublishedTime } from "@/components/news/archive-published-time";
import CustomImage from "@/components/sanity-image";

export type SearchResult = {
  _id: string;
  title: string;
  excerpt?: string | null;
  publishedAt?: string | null;
  storyType?: string | null;
  slug: string | null;
  image?: unknown;
  authors?: Array<{ name?: string | null }> | null;
  sportTitle?: string | null;
};

/** One story in search results: what it is, who wrote it, when, and the gist. */
export function SearchResultRow({
  result,
  position,
}: {
  result: SearchResult;
  position: number;
}) {
  const href = `/${result.slug}`;
  const author = result.authors?.[0]?.name;
  const kicker = [result.sportTitle, storyTypeTitle(result.storyType)]
    .filter(Boolean)
    .join(" · ");

  return (
    <li>
      <article className="group relative grid grid-cols-[1fr_6rem] items-start gap-4 py-5 sm:grid-cols-[1fr_10rem] sm:gap-6">
        <div className="min-w-0">
          {kicker ? <div className="kicker text-primary">{kicker}</div> : null}
          <h2 className="mt-1 font-semibold text-lg leading-snug group-hover:underline">
            <Link
              href={href}
              prefetch={false}
              data-search-position={position}
              className="relative after:absolute after:inset-0"
            >
              {result.title}
            </Link>
          </h2>
          {result.excerpt ? (
            <p className="mt-1 line-clamp-2 text-muted-foreground text-sm">
              {result.excerpt}
            </p>
          ) : null}
          <div className="mt-2 text-muted-foreground text-sm">
            {author}
            {author && result.publishedAt ? " · " : null}
            {result.publishedAt ? (
              <ArchivePublishedTime dateString={result.publishedAt} />
            ) : null}
          </div>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-muted">
          <CustomImage
            image={result.image as Parameters<typeof CustomImage>[0]["image"]}
            width={320}
            height={240}
            className="h-full w-full object-cover"
            mode="cover"
            sizes="(min-width: 640px) 160px, 96px"
          />
        </div>
      </article>
    </li>
  );
}
