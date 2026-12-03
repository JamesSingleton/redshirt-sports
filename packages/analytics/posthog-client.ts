import posthog from "posthog-js";

import { setAnalyticsClient } from "./index";
import { keys } from "./keys";
import { posthogBeforeSend } from "./posthog-before-send";

/** Loaded on demand by `initializeAnalytics`; keeps posthog-js out of first-load JS. */
export function startPostHog() {
  const { NEXT_PUBLIC_POSTHOG_KEY, NEXT_PUBLIC_POSTHOG_HOST } = keys();

  if (!(NEXT_PUBLIC_POSTHOG_KEY && NEXT_PUBLIC_POSTHOG_HOST)) {
    return;
  }

  posthog.init(NEXT_PUBLIC_POSTHOG_KEY, {
    before_send: posthogBeforeSend,
    // PostHog managed reverse proxy (CNAME p -> PostHog) so ad blockers don't drop events.
    api_host: "https://p.redshirtsports.com",
    ui_host: "https://us.posthog.com",
    defaults: "2026-01-30",
    capture_dead_clicks: true,
    capture_exceptions: true,
    debug: process.env.NODE_ENV === "development",
    // Opt out of capturing by default in development
    loaded: (ph) => {
      if (process.env.NODE_ENV === "development") {
        ph.opt_out_capturing();
      }
    },
  });
  setAnalyticsClient(posthog);
}
