import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  portalWireDescription,
  portalWireTitle,
  WirePage,
  WirePageSkeleton,
} from "@/components/portal/wire-page";
import { getPageMetadata } from "@/lib/global-seo-settings";
import {
  getCachedPortalCycles,
  getCachedPortalWire,
  isPortalSport,
  portalWirePath,
  recruitingIsPublic,
} from "@/lib/portal-data";

type Params = Promise<{ sport: string }>;

const KIND = "high_school";

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { sport } = await params;
  if (!recruitingIsPublic() || !isPortalSport(sport)) return {};
  const { current } = await getCachedPortalCycles(sport, KIND);
  const wire = await getCachedPortalWire(sport, current, KIND);
  return getPageMetadata({
    title: portalWireTitle(sport, current, KIND),
    description: portalWireDescription(sport, current, KIND),
    slug: portalWirePath(sport, undefined, KIND),
    // Nothing to list yet: keep the empty page out of search.
    noIndex: !wire?.rows.length,
  });
}

async function Content({ params }: { params: Params }) {
  const { sport } = await params;
  return <WirePage sport={sport} cycleYear={null} kind={KIND} />;
}

/** One sport's high school recruiting tracker: the newest class. */
export default function RecruitingPage({ params }: { params: Params }) {
  // Static: the switch is read at build time, so hidden recruiting is a real 404.
  if (!recruitingIsPublic()) notFound();
  return (
    <Suspense fallback={<WirePageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}
