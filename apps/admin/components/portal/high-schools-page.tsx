import Link from "next/link";
import { Suspense } from "react";

import { getHighSchoolsPage } from "@/actions/portal";
import { DESKS } from "@/components/portal/desks";
import type { EntryKind } from "@/components/portal/entry-fields";
import { HighSchoolList } from "@/components/portal/high-school-list";
import { PortalPushBar } from "@/components/portal/push-bar";

export type HighSchoolsSearchParams = Promise<{ q?: string }>;

function HighSchoolsFallback() {
  return (
    <div className="flex flex-col gap-6 p-6" aria-busy>
      <div className="bg-muted h-9 w-64 max-w-full animate-pulse rounded" />
      <div className="bg-muted h-14 w-full animate-pulse rounded-lg" />
      <div className="bg-muted h-80 w-full animate-pulse rounded-xl" />
    </div>
  );
}

async function HighSchoolsContent({
  kind,
  searchParams,
}: {
  kind: EntryKind;
  searchParams: HighSchoolsSearchParams;
}) {
  const desk = DESKS[kind];
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const { schools, pending } = await getHighSchoolsPage(query);
  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <Link
          href={desk.base}
          className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase hover:underline"
        >
          {desk.eyebrow}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">High schools</h1>
        <p className="text-muted-foreground max-w-2xl text-sm">
          The list the high school field picks from, shared by both desks. A new
          name or a merge changes it on every linked player; push to publish.
        </p>
      </div>
      <PortalPushBar pending={pending} />
      <HighSchoolList schools={schools} query={query} base={desk.base} />
    </div>
  );
}

/** The High schools page, under either desk. */
export function HighSchoolsPage({
  kind,
  searchParams,
}: {
  kind: EntryKind;
  searchParams: HighSchoolsSearchParams;
}) {
  return (
    <Suspense fallback={<HighSchoolsFallback />}>
      <HighSchoolsContent kind={kind} searchParams={searchParams} />
    </Suspense>
  );
}
