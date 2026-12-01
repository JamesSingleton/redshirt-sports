import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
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
  parseCycleYear,
  portalWirePath,
  recruitingIsPublic,
} from "@/lib/portal-data";

type Params = Promise<{ sport: string; year: string }>;

const KIND = "high_school";

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { sport, year } = await params;
  const cycleYear = parseCycleYear(year);
  if (!recruitingIsPublic() || !isPortalSport(sport) || cycleYear === null) {
    return {};
  }
  const wire = await getCachedPortalWire(sport, cycleYear, KIND);
  return getPageMetadata({
    title: portalWireTitle(sport, cycleYear, KIND),
    description: portalWireDescription(sport, cycleYear, KIND),
    slug: portalWirePath(sport, cycleYear, KIND),
    noIndex: !wire?.rows.length,
  });
}

async function Content({ params }: { params: Params }) {
  const { sport, year } = await params;
  const cycleYear = parseCycleYear(year);
  if (cycleYear === null || !isPortalSport(sport)) notFound();
  // The current class lives at the bare URL; one address per page.
  const { current } = await getCachedPortalCycles(sport, KIND);
  if (cycleYear === current) {
    permanentRedirect(portalWirePath(sport, undefined, KIND));
  }
  return <WirePage sport={sport} cycleYear={cycleYear} kind={KIND} />;
}

/** One sport's high school recruiting tracker for one class. */
export default function RecruitingClassPage({ params }: { params: Params }) {
  if (!recruitingIsPublic()) notFound();
  return (
    <Suspense fallback={<WirePageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}
