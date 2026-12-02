"use client";

import { playerClassLabel } from "@redshirt-sports/db/portal";
import { Badge } from "@redshirt-sports/ui/components/badge";
import { Button } from "@redshirt-sports/ui/components/button";
import { Checkbox } from "@redshirt-sports/ui/components/checkbox";
import { Input } from "@redshirt-sports/ui/components/input";
import { Label } from "@redshirt-sports/ui/components/label";
import { toast } from "@redshirt-sports/ui/components/toast";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";

import {
  dropStagedPlayer,
  enterStagedPlayers,
  type StagedPortal,
} from "@/actions/portal";
import { localNow, localToIso, TextField } from "@/components/portal/fields";

type Staged = StagedPortal["staged"][number];

const fullName = (row: Staged) =>
  `${row.firstName} ${row.lastName}${row.suffix ? ` ${row.suffix}` : ""}`;

const normalize = (text: string) => text.trim().toLowerCase();

function matches(row: Staged, query: string) {
  if (!query) return true;
  return [fullName(row), row.originName, row.position, row.sportSlug].some(
    (field) => field && normalize(field).includes(query),
  );
}

const shortDate = (date: Date | string) =>
  new Date(date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

/** A row's own link: the player's "I'm in" post, when you have it. */
const entryFor = (recruitmentId: number, link: string) => {
  const sourceUrl = link.trim();
  return sourceUrl
    ? { recruitmentId, sourceType: "social" as const, sourceUrl }
    : { recruitmentId };
};

/**
 * Opening day: every staged player in one list. Search, tick the ones who
 * posted they're in (or hit Entered on a row), and they go live on the next
 * push.
 */
export function StagedList({ staged }: { staged: Staged[] }) {
  const router = useRouter();
  const pushId = useId();
  const [pending, start] = useTransition();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [links, setLinks] = useState<Record<number, string>>({});
  const [occurredAt, setOccurredAt] = useState(localNow);
  const [push, setPush] = useState(false);

  const needle = normalize(query);
  const shown = useMemo(
    () => staged.filter((row) => matches(row, needle)),
    [staged, needle],
  );
  // Only rows still on the list count: one entered elsewhere drops out.
  const picked = staged.filter((row) => selected.has(row.recruitmentId));
  const allShownPicked =
    shown.length > 0 && shown.every((row) => selected.has(row.recruitmentId));

  const toggle = (id: number, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const enter = (rows: Staged[]) =>
    start(async () => {
      const result = await enterStagedPlayers({
        entries: rows.map((row) =>
          entryFor(row.recruitmentId, links[row.recruitmentId] ?? ""),
        ),
        occurredAt: localToIso(occurredAt),
        push,
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      const done = new Set(result.entered ?? []);
      setSelected(
        (current) => new Set([...current].filter((id) => !done.has(id))),
      );
      router.refresh();
    });

  const drop = (row: Staged) =>
    start(async () => {
      const result = await dropStagedPlayer({
        recruitmentId: row.recruitmentId,
      });
      if (result.ok) toast.success(`${fullName(row)}: ${result.message}`);
      else toast.error(result.message);
      toggle(row.recruitmentId, false);
      router.refresh();
    });

  if (staged.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nobody is staged. When a player announces they&apos;ll enter before the
        portal opens, add them with &ldquo;Staged&rdquo; ticked and they&apos;ll
        wait here.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-muted/30 flex flex-wrap items-end gap-3 rounded-lg border p-3">
        <TextField
          label="Entered at"
          type="datetime-local"
          className="w-56"
          value={occurredAt}
          onChange={setOccurredAt}
        />
        <Button
          variant="ghost"
          size="sm"
          className="mb-0.5"
          onClick={() => setOccurredAt(localNow())}
        >
          Now
        </Button>
        <div className="flex items-center gap-2 pb-2">
          <Checkbox
            id={pushId}
            checked={push}
            onCheckedChange={(checked) => setPush(checked === true)}
          />
          <Label htmlFor={pushId}>Push to site right after</Label>
        </div>
        <Button
          className="ml-auto"
          disabled={pending || picked.length === 0}
          onClick={() => enter(picked)}
        >
          {pending
            ? "Saving…"
            : picked.length === 0
              ? "Mark entered"
              : `Mark ${picked.length} entered`}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          aria-label="Search staged players"
          placeholder="Search name, school or position"
          className="w-80 max-w-full"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="text-muted-foreground text-sm">
          {needle
            ? `${shown.length} of ${staged.length}`
            : `${staged.length} staged`}
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-muted-foreground text-left text-xs">
            <tr>
              <th className="w-10 px-3 py-2">
                <Checkbox
                  aria-label="Select every player shown"
                  checked={allShownPicked}
                  onCheckedChange={(checked) =>
                    setSelected((current) => {
                      const next = new Set(current);
                      for (const row of shown) {
                        if (checked === true) next.add(row.recruitmentId);
                        else next.delete(row.recruitmentId);
                      }
                      return next;
                    })
                  }
                />
              </th>
              <th className="px-3 py-2 font-medium">Player</th>
              <th className="px-3 py-2 font-medium">Leaving</th>
              <th className="px-3 py-2 font-medium">Announced</th>
              <th className="px-3 py-2 font-medium">Their post (optional)</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((row) => {
              const id = row.recruitmentId;
              return (
                <tr key={id} className={selected.has(id) ? "bg-muted/30" : ""}>
                  <td className="px-3 py-2">
                    <Checkbox
                      aria-label={`Select ${fullName(row)}`}
                      checked={selected.has(id)}
                      onCheckedChange={(checked) =>
                        toggle(id, checked === true)
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/portal/players/${row.playerId}`}
                        className="font-medium hover:underline"
                      >
                        {fullName(row)}
                      </Link>
                      {row.position ? (
                        <Badge variant="secondary">{row.position}</Badge>
                      ) : null}
                      {row.classAtEntry ? (
                        <Badge
                          variant="outline"
                          title={playerClassLabel(row.classAtEntry) ?? ""}
                        >
                          {row.classAtEntry}
                        </Badge>
                      ) : null}
                      {row.isGradTransfer ? (
                        <Badge variant="outline">Grad</Badge>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground text-xs">
                      {row.sportSlug} {row.cycleYear}
                    </p>
                  </td>
                  <td className="px-3 py-2">{row.originName ?? "Unknown"}</td>
                  <td className="text-muted-foreground px-3 py-2 whitespace-nowrap">
                    {row.sourceUrl ? (
                      <a
                        href={row.sourceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="underline"
                      >
                        {shortDate(row.announcedAt)}
                      </a>
                    ) : (
                      shortDate(row.announcedAt)
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      type="url"
                      aria-label={`${fullName(row)}'s post`}
                      placeholder="https://"
                      className="h-8 w-56"
                      value={links[id] ?? ""}
                      onChange={(event) =>
                        setLinks((current) => ({
                          ...current,
                          [id]: event.target.value,
                        }))
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        disabled={pending}
                        onClick={() => enter([row])}
                      >
                        Entered
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        title="They changed their mind. They show as Withdrawn after the next push."
                        onClick={() => drop(row)}
                      >
                        Didn&apos;t enter
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {shown.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No staged player matches &ldquo;{query}&rdquo;.
        </p>
      ) : null}
    </div>
  );
}
