/**
 * Starts PostHog once the page has loaded and the browser is idle, so neither
 * posthog-js nor its env validation (zod) is in the JS that blocks first
 * paint and hydration. The initial pageview is still captured on init, and
 * `analytics` calls made earlier are queued (see `./index`).
 */
export const initializeAnalytics = () => {
  if (typeof window === "undefined") return;

  const start = () => {
    import("./posthog-client")
      .then(({ startPostHog }) => startPostHog())
      .catch(() => {
        // Blocked or offline: analytics stays off for this page view.
      });
  };
  const whenIdle = () => {
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(start, { timeout: 4000 });
    } else {
      setTimeout(start, 1);
    }
  };

  if (document.readyState === "complete") {
    whenIdle();
  } else {
    window.addEventListener("load", whenIdle, { once: true });
  }
};
