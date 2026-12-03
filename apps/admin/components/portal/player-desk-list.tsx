import { Badge } from "@redshirt-sports/ui/components/badge";
import { Button } from "@redshirt-sports/ui/components/button";
import Link from "next/link";
import { Suspense } from "react";

import { getPortalDesk } from "@/actions/portal";
import { DESKS } from "@/components/portal/desks";
import type { EntryKind } from "@/components/portal/entry-fields";
import { STATUS_LABELS } from "@/components/portal/labels";
import { PortalPushBar } from "@/components/portal/push-bar";

export type DeskSearchParams = Promise<{ pending?: string; before?: string }>;

function DeskFallback() {
  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="bg-muted h-9 w-64 max-w-full animate-pulse rounded" />
      <div className="bg-muted h-14 w-full animate-pulse rounded-lg" />
      <div className="bg-muted h-80 w-full animate-pulse rounded-xl" />
    </div>
  );
}

async function DeskContent({
  kind,
  searchParams,
}: {
  kind: EntryKind;
  searchParams: DeskSearchParams;
}) {
  const desk = DESKS[kind];
  const params = await searchParams;
  const pendingOnly = params.pending === "1";
  const before = Number(params.before);
  const beforeId =
    Number.isSafeInteger(before) && before > 0 ? before : undefined;
  const { pending, players } = await getPortalDesk({
    pendingOnly,
    beforeId,
    kind,
  });
  const filter = pendingOnly ? "&pending=1" : "";
  const last = players.at(-1);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase">
            {desk.eyebrow}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            {desk.title}
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm">
            {desk.blurb}
          </p>
        </div>
        <div className="flex gap-2">
          {/* Submissions and merging live on the portal desk. */}
          {kind === "transfer" ? (
            <>
              <Button variant="outline" render={<Link href="/portal/staged" />}>
                Staged
              </Button>
              <Button
                variant="outline"
                render={<Link href="/portal/submissions" />}
              >
                Submissions
              </Button>
              <Button
                variant="outline"
                render={<Link href="/portal/duplicates" />}
              >
                Possible duplicates
              </Button>
            </>
          ) : null}
          <Button
            variant="outline"
            render={<Link href={`${desk.base}/high-schools`} />}
          >
            High schools
          </Button>
          <Button render={<Link href={`${desk.base}/new`} />}>
            {desk.add}
          </Button>
        </div>
      </div>

      <PortalPushBar pending={pending} />

      <div className="flex gap-2 text-sm">
        <Link
          href={desk.base}
          className={
            pendingOnly
              ? "text-muted-foreground hover:underline"
              : "font-medium"
          }
        >
          All
        </Link>
        <span className="text-muted-foreground">·</span>
        <Link
          href={`${desk.base}?pending=1`}
          className={
            pendingOnly
              ? "font-medium"
              : "text-muted-foreground hover:underline"
          }
        >
          Not pushed
        </Link>
      </div>

      {players.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {pendingOnly ? "Nothing waiting to push." : desk.empty}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {players.map((player) => (
            <li key={player.id}>
              <Link
                href={`${desk.base}/players/${player.id}`}
                className="hover:bg-muted/50 flex flex-wrap items-center gap-2 px-4 py-3"
              >
                <span className="font-medium">
                  {player.firstName} {player.lastName}
                  {player.suffix ? ` ${player.suffix}` : ""}
                </span>
                <span className="text-muted-foreground text-xs">
                  #{player.id}
                </span>
                {player.latest.map((row) => (
                  <Badge key={row.id} variant="secondary">
                    {row.sportSlug} {row.cycleYear}:{" "}
                    {STATUS_LABELS[row.status] ?? row.status}
                    {row.destinationName ? ` · ${row.destinationName}` : ""}
                  </Badge>
                ))}
                {player.pendingSince ? (
                  <Badge variant="outline">Not pushed</Badge>
                ) : null}
                {player.hiddenAt ? (
                  <Badge variant="destructive">Hidden</Badge>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-3 text-sm">
        {beforeId ? (
          <Link
            href={`${desk.base}?${filter.slice(1)}`}
            className="hover:underline"
          >
            Newest
          </Link>
        ) : null}
        {last && players.length === 50 ? (
          <Link
            href={`${desk.base}?before=${last.id}${filter}`}
            className="hover:underline"
          >
            Older
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** A desk's player list: the transfer portal or high school recruiting. */
export function PlayerDeskList({
  kind,
  searchParams,
}: {
  kind: EntryKind;
  searchParams: DeskSearchParams;
}) {
  return (
    <Suspense fallback={<DeskFallback />}>
      <DeskContent kind={kind} searchParams={searchParams} />
    </Suspense>
  );
}
