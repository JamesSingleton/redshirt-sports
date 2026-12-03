import type { setAnalyticsClient as SetClient } from "@redshirt-sports/analytics";

type PostHog = Parameters<typeof SetClient>[0];

describe("analytics before PostHog loads", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("queues calls and sends them in order once PostHog is ready", async () => {
    const { analytics, setAnalyticsClient } = await import(
      "@redshirt-sports/analytics"
    );
    const posthog = { capture: vi.fn(), identify: vi.fn() };

    analytics.identify("user_1");
    analytics.capture("article_viewed", { slug: "a" });
    expect(posthog.capture).not.toHaveBeenCalled();

    setAnalyticsClient(posthog as unknown as PostHog);
    expect(posthog.identify).toHaveBeenCalledWith("user_1");
    expect(posthog.capture).toHaveBeenCalledWith("article_viewed", {
      slug: "a",
    });

    analytics.capture("share_clicked");
    expect(posthog.capture).toHaveBeenLastCalledWith("share_clicked");
  });

  it("keeps at most 50 queued calls", async () => {
    const { analytics, setAnalyticsClient } = await import(
      "@redshirt-sports/analytics"
    );
    const posthog = { capture: vi.fn(), identify: vi.fn() };

    for (let i = 0; i < 60; i++) analytics.capture(`event_${i}`);
    setAnalyticsClient(posthog as unknown as PostHog);

    expect(posthog.capture).toHaveBeenCalledTimes(50);
  });
});
