import { Button } from "@redshirt-sports/ui/components/button";
import Link from "next/link";
import { Suspense } from "react";

import { getStagedPortal } from "@/actions/portal";
import { PortalPushBar } from "@/components/portal/push-bar";
import { StagedList } from "@/components/portal/staged-list";

function StagedFallback() {
  return (
    <div className="flex flex-col gap-6 p-6" aria-busy>
      <div className="bg-muted h-9 w-64 max-w-full animate-pulse rounded" />
      <div className="bg-muted h-14 w-full animate-pulse rounded-lg" />
      <div className="bg-muted h-80 w-full animate-pulse rounded-xl" />
    </div>
  );
}

async function StagedContent() {
  const { staged, pending } = await getStagedPortal();
  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link
            href="/portal"
            className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase hover:underline"
          >
            Transfer portal
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight">Staged</h1>
          <p className="text-muted-foreground max-w-2xl text-sm">
            Players who said they&apos;ll enter before the portal opened. The
            tracker shows them as Announced until you mark them entered, so
            opening day is a search and a click.
          </p>
        </div>
        <Button render={<Link href="/portal/new" />}>Add player</Button>
      </div>
      <PortalPushBar pending={pending} />
      <StagedList staged={staged} />
    </div>
  );
}

export default function StagedPage() {
  return (
    <Suspense fallback={<StagedFallback />}>
      <StagedContent />
    </Suspense>
  );
}
