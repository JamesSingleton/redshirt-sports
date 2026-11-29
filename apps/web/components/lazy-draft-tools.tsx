"use client";

import dynamic from "next/dynamic";

/**
 * Draft-mode-only client components, fetched only when draft mode renders
 * them.
 *
 * Don't import these statically from the root layout: a client component
 * imported anywhere in a layout ships with every route, even when it is only
 * rendered in draft mode. `VisualEditing` from `next-sanity/visual-editing`
 * statically imports its ~570KB client component, and `DisableDraftMode`
 * uses `next-sanity/hooks`, which re-exports `@sanity/visual-editing/react`.
 * Every visitor downloaded about 190KB compressed for tools only editors use.
 *
 * The layout passes `VisualEditing` the wrapper's two server actions itself.
 * The wrapper also detects `basePath` and `trailingSlash`; this app sets
 * neither.
 */
export const LazyVisualEditing = dynamic(
  () =>
    import("next-sanity/visual-editing/client-component").then(
      (module) => module.VisualEditing,
    ),
  { ssr: false },
);

export const LazyDisableDraftMode = dynamic(
  () =>
    import("@/components/disable-draft-mode").then(
      (module) => module.DisableDraftMode,
    ),
  { ssr: false },
);
