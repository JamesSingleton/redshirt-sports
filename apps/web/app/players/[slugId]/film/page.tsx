import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  PlayerFilmFormRoute,
  type PlayerParams,
  playerFilmFormMetadata,
} from "@/components/portal/player-route";
import { portalIsPublic } from "@/lib/portal-data";

export function generateMetadata({
  params,
}: {
  params: PlayerParams;
}): Promise<Metadata> {
  return playerFilmFormMetadata(params);
}

export default function SuggestFilmPage({ params }: { params: PlayerParams }) {
  // Static: the switch is read at build time, so a hidden portal is a real 404.
  if (!portalIsPublic()) notFound();
  return (
    <Suspense>
      <PlayerFilmFormRoute params={params} />
    </Suspense>
  );
}
