import type { PostHog } from "posthog-js";

type Call = (client: PostHog) => void;

// Events sent before PostHog finishes loading. Bounded so a page where it
// never loads (no key, blocked script) can't grow this without limit.
const MAX_QUEUED_CALLS = 50;
const queued: Call[] = [];
let client: PostHog | undefined;

function run(call: Call) {
  if (client) {
    call(client);
  } else if (queued.length < MAX_QUEUED_CALLS) {
    queued.push(call);
  }
}

/**
 * The browser analytics API. `posthog-js` (about 120KB compressed) loads
 * after the page is idle, so it stays out of first-load JS; calls made before
 * then are queued and sent once it is ready.
 */
export const analytics = {
  capture: (...args: Parameters<PostHog["capture"]>) => {
    run((posthog) => {
      posthog.capture(...args);
    });
  },
  identify: (...args: Parameters<PostHog["identify"]>) => {
    run((posthog) => {
      posthog.identify(...args);
    });
  },
};

/** Called once PostHog is initialized; sends anything queued before then. */
export function setAnalyticsClient(posthog: PostHog) {
  client = posthog;
  for (const call of queued.splice(0)) call(posthog);
}
