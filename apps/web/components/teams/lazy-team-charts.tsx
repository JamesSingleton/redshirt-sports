"use client";

import dynamic from "next/dynamic";

/**
 * Team page charts, loaded after the page is interactive so recharts stays
 * out of the JS that blocks hydration. Each placeholder is the chart's exact
 * box (`h-28` / `h-40`, full width), so nothing moves when the chart arrives.
 * Keep these heights in step with `team-charts.tsx`.
 */
export const LazyPollRankSparkline = dynamic(
  () => import("./team-charts").then((module) => module.PollRankSparkline),
  {
    ssr: false,
    loading: () => <div className="h-28 w-full min-w-0" aria-hidden />,
  },
);

export const LazyRatingsTrendChart = dynamic(
  () => import("./team-charts").then((module) => module.RatingsTrendChart),
  {
    ssr: false,
    loading: () => <div className="h-40 w-full min-w-0" aria-hidden />,
  },
);
