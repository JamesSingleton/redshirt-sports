import { PORTAL_SPORT_SLUGS } from "@redshirt-sports/db/portal";
import type { MetadataRoute } from "next";

import { getBaseUrl } from "@/lib/get-base-url";
import {
  getCachedPortalCycles,
  portalIsPublic,
  portalWirePath,
  recruitingIsPublic,
} from "@/lib/portal-data";

/**
 * The portal hub, then each sport's tracker: the current cycle at its bare
 * URL, then every past cycle with published moves. The recruiting tracker
 * joins once recruiting is public. Empty while the portal is hidden.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!portalIsPublic()) return [];
  const base = getBaseUrl().replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/transfer-portal`, changeFrequency: "daily", priority: 0.9 },
  ];
  const kinds = recruitingIsPublic()
    ? (["transfer", "high_school"] as const)
    : (["transfer"] as const);
  for (const kind of kinds) {
    for (const sport of PORTAL_SPORT_SLUGS) {
      const { cycles, current } = await getCachedPortalCycles(sport, kind);
      entries.push({
        url: `${base}${portalWirePath(sport, undefined, kind)}`,
        changeFrequency: "daily",
        priority: 0.8,
      });
      for (const year of cycles) {
        if (year === current) continue;
        entries.push({
          url: `${base}${portalWirePath(sport, year, kind)}`,
          changeFrequency: "yearly",
          priority: 0.5,
        });
      }
    }
  }
  return entries;
}
