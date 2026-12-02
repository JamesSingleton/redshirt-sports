"use client";

import {
  FILM_KIND_LABELS,
  FILM_KINDS,
  FILM_SITE_LABELS,
  type FilmKind,
  isInterestEventType,
  isVisitEventType,
  MAX_FILM_PER_SPORT,
  PLAYER_ID_PROVIDER_LABELS,
  PLAYER_ID_PROVIDERS,
  type PlayerIdProvider,
  playerClassLabel,
  SCHOOL_EVENT_TYPES,
  VISIT_TYPE_LABELS,
  VISIT_TYPES,
  type VisitType,
} from "@redshirt-sports/db/portal";
import { Badge } from "@redshirt-sports/ui/components/badge";
import { Button } from "@redshirt-sports/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@redshirt-sports/ui/components/card";
import { Input } from "@redshirt-sports/ui/components/input";
import { toast } from "@redshirt-sports/ui/components/toast";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  addPlayerExternalIdAction,
  addPlayerFilmAction,
  dropStagedPlayer,
  enterPortal,
  enterStagedPlayers,
  type PortalActionResult,
  type PortalPlayerPage,
  recordPortalMove,
  recordPortalMoves,
  removePlayerExternalIdAction,
  removePlayerFilmAction,
  savePlayerBio,
  savePlayerSport,
  voidPortalMove,
} from "@/actions/portal";
import {
  EntryFields,
  type EntryValue,
  emptyEntry,
  entryPayload,
} from "@/components/portal/entry-fields";
import {
  EMPTY_SCHOOL,
  EMPTY_SOURCE,
  EVENT_LABELS,
  localNow,
  localToIso,
  OptionSelect,
  positionOptions,
  SchoolPicker,
  type SchoolValue,
  SOURCE_LABELS,
  SourceFields,
  type SourceValue,
  STATUS_LABELS,
  sourcePayload,
  TextField,
} from "@/components/portal/fields";
import { BioFields, type BioValue } from "@/components/portal/new-player-form";

type Player = PortalPlayerPage["player"];
type PlayerSport = Player["sports"][number];
type Recruitment = PlayerSport["recruitments"][number];
type Event = Recruitment["events"][number];
type Film = PlayerSport["film"][number];

const MOVE_TYPES = [
  "offered",
  "contacted",
  "visit_scheduled",
  "visited",
  "coach_visit",
  "committed",
  "decommitted",
  "signed",
  "enrolled",
  "withdrew",
] as const;
type MoveType = (typeof MOVE_TYPES)[number];

const needsSchool = (type: string) =>
  (SCHOOL_EVENT_TYPES as readonly string[]).includes(type);

const asText = (value: string | number | null | undefined) =>
  value === null || value === undefined ? "" : String(value);

const formatDate = (date: Date | string) =>
  new Date(date).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** Run an action, toast its result, and reload the page's data. */
function useRunner() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (action: () => Promise<PortalActionResult>, onOk?: () => void) =>
    start(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(result.message);
        onOk?.();
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  return { pending, run };
}

function BioCard({ player }: { player: Player }) {
  const { pending, run } = useRunner();
  const [bio, setBio] = useState<BioValue>({
    firstName: player.firstName,
    lastName: player.lastName,
    suffix: asText(player.suffix),
    hometownCity: asText(player.hometownCity),
    hometownState: asText(player.hometownState),
    highSchoolName: asText(player.highSchoolName),
    hsGradYear: asText(player.hsGradYear),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Bio</CardTitle>
        <CardDescription>
          Renaming changes the URL slug; the old link still works by id.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <BioFields value={bio} onChange={setBio} />
        <div>
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              run(() => savePlayerBio({ playerId: player.id, bio }))
            }
          >
            Save bio
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** The site whose player page link holds each provider's id. */
const PROVIDER_SITES: Record<PlayerIdProvider, string> = {
  espn: "espn.com",
  ncaa: "stats.ncaa.org",
};

function ExternalIdsCard({
  playerId,
  ids,
}: {
  playerId: number;
  ids: PortalPlayerPage["externalIds"];
}) {
  const { pending, run } = useRunner();
  const missing = PLAYER_ID_PROVIDERS.filter(
    (provider) => !ids.some((row) => row.provider === provider),
  );
  const [provider, setProvider] = useState<PlayerIdProvider>(
    missing[0] ?? "espn",
  );
  const [value, setValue] = useState("");
  const chosen = missing.includes(provider) ? provider : missing[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Public ids</CardTitle>
        <CardDescription>
          Their ESPN and NCAA stats ids, to spot the same player entered twice.
          Never shown on the site. The number in their espn.com or
          stats.ncaa.org page link, not their NCAA Eligibility Center ID: we
          don't keep that.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {ids.length > 0 ? (
          <ul className="flex flex-col divide-y rounded-md border text-sm">
            {ids.map((row) => {
              const label =
                PLAYER_ID_PROVIDER_LABELS[row.provider as PlayerIdProvider] ??
                row.provider;
              return (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 px-3 py-2"
                >
                  <span>
                    <span className="font-medium">{label}</span>{" "}
                    <span className="tabular-nums">{row.externalId}</span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    aria-label={`Remove ${label} id ${row.externalId}`}
                    onClick={() =>
                      run(() =>
                        removePlayerExternalIdAction({ playerId, id: row.id }),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">No ids yet.</p>
        )}
        {chosen ? (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              run(
                () =>
                  addPlayerExternalIdAction({
                    playerId,
                    provider: chosen,
                    value,
                  }),
                () => setValue(""),
              );
            }}
          >
            <OptionSelect
              label="Site"
              value={chosen}
              onChange={(next) => setProvider(next as PlayerIdProvider)}
              allowNone={false}
              className="w-36"
              options={missing.map((option) => ({
                value: option,
                label: PLAYER_ID_PROVIDER_LABELS[option],
              }))}
            />
            <TextField
              label={`${PROVIDER_SITES[chosen]} link or id`}
              value={value}
              onChange={setValue}
              className="w-80"
              maxLength={300}
              autoComplete="off"
            />
            <Button size="sm" type="submit" disabled={pending || !value.trim()}>
              Add id
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}

function EventRow({
  playerId,
  event,
  highSchool = false,
}: {
  playerId: number;
  event: Event;
  /** A high school recruitment opens; it doesn't enter the portal. */
  highSchool?: boolean;
}) {
  const { pending, run } = useRunner();
  const [undoing, setUndoing] = useState(false);
  const [reason, setReason] = useState("");
  const voided = event.voidedAt !== null;
  return (
    <li className="flex flex-col gap-1 border-l-2 py-1 pl-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span
          className={
            voided ? "text-muted-foreground line-through" : "font-medium"
          }
        >
          {highSchool && event.type === "entered"
            ? "Recruitment opened"
            : (EVENT_LABELS[event.type] ?? event.type)}
          {event.schoolName ? `: ${event.schoolName}` : ""}
        </span>
        {event.visitType ? (
          <Badge variant="outline">
            {VISIT_TYPE_LABELS[event.visitType as VisitType] ?? event.visitType}
          </Badge>
        ) : null}
        {event.recruiterName ? (
          <span className="text-muted-foreground text-xs">
            {event.type === "coach_visit" ? "by" : "recruited by"}{" "}
            {event.recruiterName}
          </span>
        ) : null}
        <span className="text-muted-foreground text-xs">
          {formatDate(event.occurredAt)}
        </span>
        {voided ? (
          <Badge variant="outline">
            Undone{event.voidReason ? `: ${event.voidReason}` : ""}
          </Badge>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => setUndoing((open) => !open)}
          >
            Undo
          </Button>
        )}
      </div>
      {event.sourceType || event.sourceUrl || event.sourceNote ? (
        <p className="text-muted-foreground text-xs">
          Source:{" "}
          {[
            event.sourceType
              ? SOURCE_LABELS[event.sourceType as keyof typeof SOURCE_LABELS]
              : null,
            event.sourceNote,
          ]
            .filter(Boolean)
            .join(" · ")}
          {event.sourceUrl ? (
            <>
              {" "}
              <a
                href={event.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="underline"
              >
                source link
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {undoing && !voided ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="h-8 w-64"
            placeholder="Why (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(
                () => voidPortalMove({ playerId, eventId: event.id, reason }),
                () => setUndoing(false),
              )
            }
          >
            Undo this
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function MoveForm({
  playerId,
  recruitment,
}: {
  playerId: number;
  recruitment: Recruitment;
}) {
  const { pending, run } = useRunner();
  const destination: SchoolValue = recruitment.destinationName
    ? {
        schoolId: recruitment.destinationSchoolId,
        schoolName: recruitment.destinationSchoolId
          ? null
          : recruitment.destinationName,
        label: recruitment.destinationName,
      }
    : EMPTY_SCHOOL;
  const [type, setType] = useState<MoveType>(
    recruitment.status === "entered" ? "committed" : "signed",
  );
  const [school, setSchool] = useState<SchoolValue>(
    recruitment.status === "entered" ? EMPTY_SCHOOL : destination,
  );
  // Offers, contact, and visits often come from several schools at once.
  const [moreSchools, setMoreSchools] = useState<SchoolValue[]>([]);
  // One coach visits at a time, so a coach visit is one school.
  const manySchools = isInterestEventType(type) && type !== "coach_visit";
  const [occurredAt, setOccurredAt] = useState(localNow());
  const [source, setSource] = useState<SourceValue>(EMPTY_SOURCE);
  const [recruiterName, setRecruiterName] = useState("");
  const [visitType, setVisitType] = useState<VisitType | "">("");
  // Each school has its own recruiter, so the field is for one school at a time.
  const namesRecruiter = isInterestEventType(type) && moreSchools.length === 0;
  const coachVisit = type === "coach_visit";

  const reset = () => {
    setSchool(EMPTY_SCHOOL);
    setMoreSchools([]);
    setRecruiterName("");
    setVisitType("");
    setOccurredAt(localNow());
    setSource(EMPTY_SOURCE);
  };

  return (
    <div className="bg-muted/30 flex flex-col gap-3 rounded-md border p-3">
      <p className="text-sm font-medium">Record what happened next</p>
      <div className="flex flex-wrap items-end gap-3">
        <OptionSelect
          label="What"
          value={type}
          allowNone={false}
          className="w-64"
          onChange={(next) => {
            const nextType = next as MoveType;
            setType(nextType);
            // The school they're backing out of, signing with, or enrolling at
            // is almost always the current destination.
            if (
              ["decommitted", "signed", "enrolled"].includes(nextType) &&
              destination.label
            ) {
              setSchool(destination);
            } else if (
              isInterestEventType(nextType) ||
              nextType === "committed"
            ) {
              setSchool(EMPTY_SCHOOL);
            }
            if (!isInterestEventType(nextType) || nextType === "coach_visit") {
              setMoreSchools([]);
            }
          }}
          options={MOVE_TYPES.map((value) => ({
            value,
            label: EVENT_LABELS[value] ?? value,
          }))}
        />
        {needsSchool(type) ? (
          <SchoolPicker label="School" value={school} onChange={setSchool} />
        ) : null}
        {manySchools
          ? moreSchools.map((extra, index) => (
              <SchoolPicker
                key={index}
                label={`School ${index + 2}`}
                value={extra}
                onChange={(next) =>
                  setMoreSchools((current) =>
                    current.map((value, i) => (i === index ? next : value)),
                  )
                }
              />
            ))
          : null}
        {manySchools && moreSchools.length < 11 ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() =>
              setMoreSchools((current) => [...current, EMPTY_SCHOOL])
            }
          >
            + Another school
          </Button>
        ) : null}
        {isVisitEventType(type) ? (
          <OptionSelect
            label="Visit type"
            value={visitType}
            onChange={(next) => setVisitType(next as VisitType | "")}
            className="w-40"
            options={VISIT_TYPES.map((option) => ({
              value: option,
              label: VISIT_TYPE_LABELS[option],
            }))}
          />
        ) : null}
        {namesRecruiter ? (
          <TextField
            label={coachVisit ? "Coach who visited" : "Recruited by (optional)"}
            placeholder="Their position coach"
            className="w-56"
            maxLength={80}
            value={recruiterName}
            onChange={setRecruiterName}
          />
        ) : null}
        <TextField
          label="When"
          type="datetime-local"
          className="w-56"
          value={occurredAt}
          onChange={setOccurredAt}
        />
      </div>
      <SourceFields value={source} onChange={setSource} />
      <div>
        <Button
          size="sm"
          disabled={pending}
          onClick={() => {
            const base = {
              recruitmentId: recruitment.id,
              type,
              visitType: isVisitEventType(type) && visitType ? visitType : null,
              occurredAt: localToIso(occurredAt),
              ...sourcePayload(source),
            };
            const schools = [
              school,
              ...(manySchools ? moreSchools : []),
            ].filter(
              (value, index) =>
                index === 0 || value.schoolId || value.schoolName,
            );
            run(
              () =>
                schools.length > 1
                  ? recordPortalMoves({
                      playerId,
                      moves: schools.map((value) => ({
                        ...base,
                        school: {
                          schoolId: value.schoolId,
                          schoolName: value.schoolName,
                        },
                      })),
                    })
                  : recordPortalMove({
                      playerId,
                      move: {
                        ...base,
                        recruiterName: namesRecruiter ? recruiterName : null,
                        school: needsSchool(type)
                          ? {
                              schoolId: school.schoolId,
                              schoolName: school.schoolName,
                            }
                          : null,
                      },
                    }),
              reset,
            );
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );
}

/** A staged entry has two ways forward: they're officially in, or they never entered. */
function StagedForm({
  playerId,
  recruitment,
}: {
  playerId: number;
  recruitment: Recruitment;
}) {
  const { pending, run } = useRunner();
  const [occurredAt, setOccurredAt] = useState(localNow());
  const [source, setSource] = useState<SourceValue>(EMPTY_SOURCE);
  return (
    <div className="flex flex-col gap-3 rounded-md border border-dashed p-3">
      <p className="text-sm">
        <span className="font-medium">Staged.</span>{" "}
        <span className="text-muted-foreground">
          Off the site, even when you push, until they&apos;re officially in.
        </span>
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="Entered"
          type="datetime-local"
          className="w-56"
          value={occurredAt}
          onChange={setOccurredAt}
        />
      </div>
      <SourceFields value={source} onChange={setSource} />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const result = await enterStagedPlayers({
                entries: [
                  { recruitmentId: recruitment.id, ...sourcePayload(source) },
                ],
                occurredAt: localToIso(occurredAt),
              });
              return { ...result, playerId };
            })
          }
        >
          Mark entered
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() =>
            run(() => dropStagedPlayer({ recruitmentId: recruitment.id }))
          }
        >
          Didn&apos;t enter
        </Button>
      </div>
    </div>
  );
}

function RecruitmentBlock({
  playerId,
  recruitment,
}: {
  playerId: number;
  recruitment: Recruitment;
}) {
  const open = recruitment.closedAt === null;
  const staged = recruitment.status === "announced";
  const highSchool = recruitment.kind === "high_school";
  const offers = recruitment.events.filter(
    (event) => event.type === "offered" && event.voidedAt === null,
  );
  return (
    <div className="flex flex-col gap-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">
          {highSchool
            ? `Class of ${recruitment.cycleYear}: high school recruit`
            : `${recruitment.cycleYear}: ${recruitment.originName ?? "Unknown school"}`}
          {recruitment.destinationName
            ? ` → ${recruitment.destinationName}`
            : ""}
        </p>
        <Badge variant={staged ? "outline" : open ? "default" : "secondary"}>
          {STATUS_LABELS[recruitment.status] ?? recruitment.status}
        </Badge>
        {recruitment.classAtEntry ? (
          <Badge
            variant="outline"
            title={playerClassLabel(recruitment.classAtEntry) ?? ""}
          >
            {recruitment.classAtEntry}
          </Badge>
        ) : null}
        {recruitment.isGradTransfer ? (
          <Badge variant="outline">Grad transfer</Badge>
        ) : null}
        {offers.length > 0 ? (
          <span className="text-muted-foreground text-xs">
            {offers.length} offer{offers.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      <ol className="flex flex-col gap-1">
        {recruitment.events.map((event) => (
          <EventRow
            key={event.id}
            playerId={playerId}
            event={event}
            highSchool={highSchool}
          />
        ))}
      </ol>
      {staged ? (
        <StagedForm playerId={playerId} recruitment={recruitment} />
      ) : open ? (
        <MoveForm playerId={playerId} recruitment={recruitment} />
      ) : null}
    </div>
  );
}

function EnterPortalForm({
  playerId,
  sports,
  sportId,
  lockSport,
  origin,
  allowHighSchool,
  onDone,
}: {
  playerId: number;
  sports: PortalPlayerPage["sports"];
  sportId: string;
  lockSport: boolean;
  origin: SchoolValue | null;
  /** Only for a sport with no college career on file. */
  allowHighSchool: boolean;
  onDone: () => void;
}) {
  const { pending, run } = useRunner();
  const [entry, setEntry] = useState<EntryValue>(() =>
    emptyEntry(sportId, origin ?? EMPTY_SCHOOL),
  );
  return (
    <div className="bg-muted/30 flex flex-col gap-3 rounded-md border p-3">
      <EntryFields
        value={entry}
        onChange={setEntry}
        sports={sports}
        lockedSport={lockSport}
        lockedOrigin={origin !== null}
        allowHighSchool={allowHighSchool}
      />
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            run(
              () => enterPortal({ playerId, entry: entryPayload(entry) }),
              onDone,
            )
          }
        >
          {entry.kind === "high_school" ? "Save recruit" : "Save entry"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** Links to film elsewhere. Published: the site links out, never embeds. */
function FilmList({
  playerId,
  sport,
}: {
  playerId: number;
  sport: PlayerSport;
}) {
  const { pending, run } = useRunner();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<FilmKind>("highlights");
  const [postedOn, setPostedOn] = useState("");
  const full = sport.film.length >= MAX_FILM_PER_SPORT;
  const reset = () => {
    setUrl("");
    setTitle("");
    setKind("highlights");
    setPostedOn("");
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-medium">Film</p>
        <p className="text-muted-foreground text-xs">
          Hudl, YouTube, X, Instagram, MaxPreps, or Vimeo. The site links out to
          them. Up to {MAX_FILM_PER_SPORT}.
        </p>
      </div>
      {sport.film.length > 0 ? (
        <ul className="flex flex-col divide-y rounded-md border text-sm">
          {sport.film.map((film: Film) => (
            <li
              key={film.id}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <span className="min-w-0">
                <a
                  href={film.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate font-medium hover:underline"
                >
                  {film.title}
                </a>
                <span className="text-muted-foreground text-xs">
                  {FILM_SITE_LABELS[film.site]} · {FILM_KIND_LABELS[film.kind]}
                  {film.postedOn ? ` · ${film.postedOn}` : ""}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                aria-label={`Remove film ${film.title}`}
                onClick={() =>
                  run(() => removePlayerFilmAction({ playerId, id: film.id }))
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {full ? null : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () =>
                addPlayerFilmAction({
                  playerId,
                  film: {
                    playerSportId: sport.id,
                    url,
                    title,
                    kind,
                    postedOn,
                  },
                }),
              reset,
            );
          }}
        >
          <TextField
            label="Link"
            type="url"
            placeholder="https://"
            value={url}
            onChange={setUrl}
            className="w-72"
            maxLength={500}
            autoComplete="off"
          />
          <TextField
            label="Title"
            value={title}
            onChange={setTitle}
            className="w-64"
            maxLength={120}
          />
          <OptionSelect
            label="Kind"
            value={kind}
            onChange={(next) => setKind(next as FilmKind)}
            allowNone={false}
            className="w-36"
            options={FILM_KINDS.map((option) => ({
              value: option,
              label: FILM_KIND_LABELS[option],
            }))}
          />
          <TextField
            label="Posted"
            type="date"
            value={postedOn}
            onChange={setPostedOn}
            className="w-40"
          />
          <Button
            size="sm"
            type="submit"
            disabled={pending || !url.trim() || !title.trim()}
          >
            Add film
          </Button>
        </form>
      )}
    </div>
  );
}

function SportCard({
  player,
  sport,
  sports,
}: {
  player: Player;
  sport: PlayerSport;
  sports: PortalPlayerPage["sports"];
}) {
  const { pending, run } = useRunner();
  const [entering, setEntering] = useState(false);
  const [position, setPosition] = useState(asText(sport.position));
  const [heightIn, setHeightIn] = useState(asText(sport.heightIn));
  const [weightLb, setWeightLb] = useState(asText(sport.weightLb));
  const [jerseyNumber, setJerseyNumber] = useState(asText(sport.jerseyNumber));
  const current = sport.enrollments.find((row) => row.endYear === null);
  const hasOpen = sport.recruitments.some((row) => row.closedAt === null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{sport.sportName}</CardTitle>
        <CardDescription>
          {current
            ? `At ${current.schoolName} since ${current.startYear}`
            : "No current school on file"}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-3">
          <OptionSelect
            label="Position"
            value={position}
            onChange={setPosition}
            options={positionOptions(sport.sportSlug)}
            className="w-56"
          />
          <TextField
            label="Height (in)"
            inputMode="numeric"
            className="w-24"
            value={heightIn}
            onChange={setHeightIn}
          />
          <TextField
            label="Weight (lb)"
            inputMode="numeric"
            className="w-24"
            value={weightLb}
            onChange={setWeightLb}
          />
          <TextField
            label="Number"
            inputMode="numeric"
            className="w-20"
            maxLength={2}
            value={jerseyNumber}
            onChange={setJerseyNumber}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(() =>
                savePlayerSport({
                  playerId: player.id,
                  sportId: sport.sportId,
                  attributes: {
                    position: position || null,
                    heightIn,
                    weightLb,
                    jerseyNumber,
                  },
                }),
              )
            }
          >
            Save
          </Button>
        </div>

        <FilmList playerId={player.id} sport={sport} />

        {sport.recruitments.map((recruitment) => (
          <RecruitmentBlock
            key={recruitment.id}
            playerId={player.id}
            recruitment={recruitment}
          />
        ))}

        {hasOpen ? null : entering ? (
          <EnterPortalForm
            playerId={player.id}
            sports={sports}
            sportId={sport.sportId}
            lockSport
            origin={
              current
                ? {
                    schoolId: current.schoolId,
                    schoolName: current.schoolId ? null : current.schoolName,
                    label: current.schoolName,
                  }
                : null
            }
            allowHighSchool={sport.enrollments.length === 0}
            onDone={() => setEntering(false)}
          />
        ) : (
          <div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEntering(true)}
            >
              {sport.enrollments.length === 0
                ? "Open a recruitment"
                : "Entered the portal again"}
            </Button>
          </div>
        )}

        {sport.enrollments.length > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">Career</p>
            <ul className="text-muted-foreground text-sm">
              {sport.enrollments.map((row) => (
                <li key={row.id}>
                  {row.schoolName}, {row.startYear}–{row.endYear ?? "now"}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PlayerDesk({ page }: { page: PortalPlayerPage }) {
  const { player, sports, externalIds } = page;
  const [addingSport, setAddingSport] = useState(false);
  const otherSports = sports.filter(
    (sport) => !player.sports.some((row) => row.sportId === sport.id),
  );

  return (
    <div className="flex flex-col gap-6">
      <BioCard player={player} />
      <ExternalIdsCard playerId={player.id} ids={externalIds} />
      {player.sports.map((sport) => (
        <SportCard
          key={sport.id}
          player={player}
          sport={sport}
          sports={sports}
        />
      ))}
      {otherSports.length > 0 ? (
        addingSport ? (
          <Card>
            <CardHeader>
              <CardTitle>Recruitment in another sport</CardTitle>
            </CardHeader>
            <CardContent>
              <EnterPortalForm
                playerId={player.id}
                sports={otherSports}
                sportId={otherSports[0]?.id ?? ""}
                lockSport={false}
                origin={null}
                allowHighSchool
                onDone={() => setAddingSport(false)}
              />
            </CardContent>
          </Card>
        ) : (
          <div>
            <Button variant="outline" onClick={() => setAddingSport(true)}>
              {player.sports.length === 0
                ? "Open a recruitment"
                : "Add a recruitment in another sport"}
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}
