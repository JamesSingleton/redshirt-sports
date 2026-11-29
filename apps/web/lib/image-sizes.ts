/**
 * `sizes` presets for Sanity images: how wide each image renders, so the
 * browser downloads the right width from the srcset.
 *
 * Keep this out of `components/sanity-image.tsx`. That module is
 * `"use client"`, and a server component that imports a plain value from a
 * client module gets a client-reference stub, not the object. Every preset
 * read in a server component came back `undefined`, so server-rendered
 * images shipped with no `sizes` and browsers fetched widths for the full
 * viewport (the 1800px home hero for an 854px slot).
 */
export const IMAGE_SIZES = {
  articleCard:
    "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw",
  articleHero: "(max-width: 1024px) 100vw, min(1200px, 70vw)",
  homeHero: "(max-width: 1024px) 100vw, 66vw",
  articleInline: "(max-width: 1024px) 100vw, min(720px, 70vw)",
  teamFeatured: "(max-width: 768px) 100vw, 50vw",
  teamThumbnail: "180px",
  /** "Articles you might also like" thumbnail: 6rem, 8rem from `sm`. */
  relatedThumb: "(min-width: 640px) 128px, 96px",
  /** School logo chips (e.g. "Schools in this article"). */
  logoChip: "32px",
} as const;
