"use client";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@redshirt-sports/ui/components/alert-dialog";
import { Button } from "@redshirt-sports/ui/components/button";
import { Input } from "@redshirt-sports/ui/components/input";
import { SearchPicker } from "@redshirt-sports/ui/components/search-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@redshirt-sports/ui/components/table";
import { toast } from "@redshirt-sports/ui/components/toast";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";

import {
  createHighSchoolAction,
  findHighSchools,
  type HighSchoolsPage,
  mergeHighSchoolsAction,
  saveHighSchool,
} from "@/actions/portal";
import { TextField } from "@/components/portal/fields";

type School = HighSchoolsPage["schools"][number];
type Found = Awaited<ReturnType<typeof findHighSchools>>[number];

interface Draft {
  name: string;
  city: string;
  state: string;
}

const BLANK: Draft = { name: "", city: "", state: "" };

const place = (school: { city: string | null; state: string | null }) =>
  [school.city, school.state].filter(Boolean).join(", ");

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

function SchoolFields({
  value,
  onChange,
}: {
  value: Draft;
  onChange: (value: Draft) => void;
}) {
  return (
    <>
      <TextField
        label="Name"
        required
        className="w-72"
        value={value.name}
        onChange={(name) => onChange({ ...value, name })}
      />
      <TextField
        label="City"
        className="w-44"
        value={value.city}
        onChange={(city) => onChange({ ...value, city })}
      />
      <TextField
        label="State"
        className="w-20"
        value={value.state}
        onChange={(state) => onChange({ ...value, state })}
      />
    </>
  );
}

/**
 * The managed list of high schools: search it, add to it, fix a name or
 * place, and fold a duplicate into the school to keep. A rename or merge
 * changes the name on every linked player, so they wait for the next push.
 */
export function HighSchoolList({
  schools,
  query,
  base,
}: {
  schools: School[];
  query: string;
  /** The desk this page sits under: /portal or /recruiting. */
  base: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(query);
  const [adding, setAdding] = useState<Draft>(BLANK);
  const [editing, setEditing] = useState<{ id: number; draft: Draft } | null>(
    null,
  );
  const [merging, setMerging] = useState<School | null>(null);
  const [keep, setKeep] = useState<Found | null>(null);

  const run = (
    action: () => Promise<{ ok: boolean; message: string }>,
    done?: () => void,
  ) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(result.message);
        done?.();
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const q = search.trim();
    router.push(
      q
        ? `${base}/high-schools?q=${encodeURIComponent(q)}`
        : `${base}/high-schools`,
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          run(
            () => createHighSchoolAction(adding),
            () => setAdding(BLANK),
          );
        }}
      >
        <SchoolFields value={adding} onChange={setAdding} />
        <Button type="submit" disabled={pending || !adding.name.trim()}>
          Add high school
        </Button>
      </form>

      <form role="search" className="flex gap-2" onSubmit={submitSearch}>
        <Input
          aria-label="Search high schools"
          placeholder="Search by name or city"
          className="w-72"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
        {query ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSearch("");
              router.push(`${base}/high-schools`);
            }}
          >
            Clear
          </Button>
        ) : null}
      </form>

      {schools.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {query
            ? `No high school matches “${query}”.`
            : "No high schools yet."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>City, state</TableHead>
              <TableHead className="text-right">Players</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {schools.map((school) =>
              editing?.id === school.id ? (
                <TableRow key={school.id}>
                  <TableCell colSpan={4}>
                    <form
                      className="flex flex-wrap items-end gap-3 py-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        run(
                          () =>
                            saveHighSchool({
                              id: school.id,
                              school: editing.draft,
                            }),
                          () => setEditing(null),
                        );
                      }}
                    >
                      <SchoolFields
                        value={editing.draft}
                        onChange={(draft) => setEditing({ ...editing, draft })}
                      />
                      <Button type="submit" disabled={pending}>
                        Save
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setEditing(null)}
                      >
                        Cancel
                      </Button>
                    </form>
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={school.id}>
                  <TableCell className="font-medium">{school.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {place(school) || "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {school.players}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit ${school.name}`}
                        onClick={() =>
                          setEditing({
                            id: school.id,
                            draft: {
                              name: school.name,
                              city: school.city ?? "",
                              state: school.state ?? "",
                            },
                          })
                        }
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Merge ${school.name}`}
                        onClick={() => {
                          setKeep(null);
                          setMerging(school);
                        }}
                      >
                        Merge…
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ),
            )}
          </TableBody>
        </Table>
      )}

      <AlertDialog
        open={merging !== null}
        onOpenChange={(open) => {
          if (!open) setMerging(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Merge {merging?.name}</AlertDialogTitle>
            <AlertDialogDescription>
              {merging
                ? `Pick the school to keep. ${plural(merging.players, "player")} move${merging.players === 1 ? "s" : ""} to it and take its name, and ${merging.name} comes off the list. This can't be undone.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <SearchPicker<Found>
            label="Keep"
            valueLabel={
              keep
                ? `${keep.name}${place(keep) ? ` (${place(keep)})` : ""}`
                : ""
            }
            selectedKey={keep ? String(keep.id) : null}
            placeholder="Pick the school to keep"
            searchLabel="Search high schools"
            className="w-full"
            load={async (text) =>
              (await findHighSchools(text)).filter(
                (found) => found.id !== merging?.id,
              )
            }
            itemKey={(found) => String(found.id)}
            itemLabel={(found) => found.name}
            renderItem={(found) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{found.name}</span>
                <span className="text-muted-foreground truncate text-xs">
                  {[place(found), plural(found.players, "player")]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            )}
            onPick={setKeep}
          />
          <AlertDialogFooter>
            <AlertDialogClose>Cancel</AlertDialogClose>
            <AlertDialogClose
              variant="destructive"
              disabled={!keep || pending}
              onClick={() => {
                if (!merging || !keep) return;
                const fromId = merging.id;
                const intoId = keep.id;
                run(() => mergeHighSchoolsAction({ fromId, intoId }));
              }}
            >
              Merge
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
