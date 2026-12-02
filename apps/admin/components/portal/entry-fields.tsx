"use client";

import {
  guessOriginStartYear,
  PLAYER_CLASSES,
} from "@redshirt-sports/db/portal";
import { Checkbox } from "@redshirt-sports/ui/components/checkbox";
import { Label } from "@redshirt-sports/ui/components/label";
import { useId } from "react";

import type { PortalDesk } from "@/actions/portal";
import {
  DateTimeField,
  defaultCycleYear,
  EMPTY_SCHOOL,
  EMPTY_SOURCE,
  localNow,
  localToIso,
  OptionSelect,
  positionOptions,
  SchoolPicker,
  type SchoolValue,
  SourceFields,
  type SourceValue,
  sourcePayload,
  TextField,
} from "@/components/portal/fields";

type Sport = PortalDesk["sports"][number];

export type EntryKind = "transfer" | "high_school";

export interface EntryValue {
  kind: EntryKind;
  sportId: string;
  cycleYear: string;
  origin: SchoolValue;
  enteredAt: string;
  classAtEntry: string;
  eligibilityYears: string;
  isGradTransfer: boolean;
  /** First season at the school they're leaving; blank guesses from the class. */
  originStartYear: string;
  /** Announced, but the window isn't open: shown as Announced until entered. */
  staged: boolean;
  position: string;
  heightIn: string;
  weightLb: string;
  source: SourceValue;
}

export function emptyEntry(
  sportId = "",
  origin: SchoolValue = EMPTY_SCHOOL,
): EntryValue {
  return {
    kind: "transfer",
    sportId,
    cycleYear: String(defaultCycleYear()),
    origin,
    enteredAt: localNow(),
    classAtEntry: "",
    eligibilityYears: "",
    isGradTransfer: false,
    originStartYear: "",
    staged: false,
    position: "",
    heightIn: "",
    weightLb: "",
    source: EMPTY_SOURCE,
  };
}

/** The shape `entrySchema` in `actions/portal.ts` parses. */
export function entryPayload(entry: EntryValue) {
  const attributes = {
    position: entry.position || null,
    heightIn: entry.heightIn,
    weightLb: entry.weightLb,
  };
  if (entry.kind === "high_school") {
    return {
      kind: "high_school" as const,
      sportId: entry.sportId,
      cycleYear: entry.cycleYear,
      enteredAt: localToIso(entry.enteredAt),
      attributes,
      ...sourcePayload(entry.source),
    };
  }
  return {
    kind: "transfer" as const,
    sportId: entry.sportId,
    cycleYear: entry.cycleYear,
    origin: {
      schoolId: entry.origin.schoolId,
      schoolName: entry.origin.schoolName,
    },
    enteredAt: localToIso(entry.enteredAt),
    classAtEntry: entry.classAtEntry || null,
    eligibilityYears: entry.eligibilityYears,
    isGradTransfer: entry.isGradTransfer,
    originStartYear: entry.originStartYear,
    staged: entry.staged,
    attributes,
    ...sourcePayload(entry.source),
  };
}

const KIND_OPTIONS = [
  { value: "transfer", label: "Transfer portal" },
  { value: "high_school", label: "High school recruit" },
];

/**
 * A recruitment opening: a player entering the transfer portal, or a high
 * school recruit's class. `lockedSport` hides the sport picker when the entry
 * is for a sport the page already chose; `allowHighSchool` offers the high
 * school kind (not for a player who has already played in college).
 */
export function EntryFields({
  value,
  onChange,
  sports,
  lockedSport = false,
  lockedOrigin = false,
  allowHighSchool = true,
}: {
  value: EntryValue;
  onChange: (value: EntryValue) => void;
  sports: Sport[];
  lockedSport?: boolean;
  lockedOrigin?: boolean;
  allowHighSchool?: boolean;
}) {
  const gradId = useId();
  const stagedId = useId();
  const set = (patch: Partial<EntryValue>) => onChange({ ...value, ...patch });
  const sportSlug = sports.find((sport) => sport.id === value.sportId)?.slug;
  const highSchool = value.kind === "high_school";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        {allowHighSchool ? (
          <OptionSelect
            label="Type"
            value={value.kind}
            allowNone={false}
            className="w-52"
            onChange={(kind) => set({ kind: kind as EntryKind })}
            options={KIND_OPTIONS}
          />
        ) : null}
        {lockedSport ? null : (
          <OptionSelect
            label="Sport"
            value={value.sportId}
            allowNone={false}
            placeholder="Pick a sport"
            onChange={(sportId) => set({ sportId, position: "" })}
            options={sports.map((sport) => ({
              value: sport.id,
              label: sport.name,
            }))}
          />
        )}
        <TextField
          label={highSchool ? "Class of" : "Cycle"}
          inputMode="numeric"
          className="w-24"
          value={value.cycleYear}
          onChange={(cycleYear) => set({ cycleYear })}
        />
        <DateTimeField
          label={
            highSchool
              ? "Recruiting since"
              : value.staged
                ? "Announced"
                : "Entered"
          }
          value={value.enteredAt}
          onChange={(enteredAt) => set({ enteredAt })}
        />
      </div>
      {highSchool ? null : (
        <div className="flex items-start gap-2">
          <Checkbox
            id={stagedId}
            className="mt-0.5"
            checked={value.staged}
            onCheckedChange={(checked) => set({ staged: checked === true })}
          />
          <div className="flex flex-col gap-0.5">
            <Label htmlFor={stagedId}>
              Staged: announced, but the portal isn&apos;t open yet
            </Label>
            <p className="text-muted-foreground text-xs">
              Shows as &ldquo;Announced&rdquo; on the tracker after a push, not
              as entered. Mark them entered from the Staged page once
              they&apos;re officially in.
            </p>
          </div>
        </div>
      )}
      {/* A high school recruit leaves no college and has no college class yet. */}
      <div className={highSchool ? "hidden" : "flex flex-wrap items-end gap-3"}>
        {lockedOrigin ? (
          <div className="flex flex-col gap-1.5">
            <Label>Leaving</Label>
            <p className="py-2 text-sm">{value.origin.label}</p>
          </div>
        ) : (
          <SchoolPicker
            label="Leaving"
            value={value.origin}
            onChange={(origin) => set({ origin })}
          />
        )}
        <OptionSelect
          label="Class"
          value={value.classAtEntry}
          onChange={(classAtEntry) => set({ classAtEntry })}
          options={PLAYER_CLASSES.map((item) => ({
            value: item.code,
            label: `${item.code} · ${item.label}`,
          }))}
        />
        {/* A player we already have at the school keeps the year on file. */}
        {lockedOrigin ? null : (
          <TextField
            label="There since"
            inputMode="numeric"
            className="w-24"
            maxLength={4}
            placeholder={String(
              guessOriginStartYear(
                Number(value.cycleYear) || new Date().getFullYear(),
                value.classAtEntry,
              ),
            )}
            title="First season at the school they're leaving. Blank uses the guess from their class."
            value={value.originStartYear}
            onChange={(originStartYear) => set({ originStartYear })}
          />
        )}
        <TextField
          label="Years left"
          inputMode="numeric"
          className="w-24"
          value={value.eligibilityYears}
          onChange={(eligibilityYears) => set({ eligibilityYears })}
        />
        <div className="flex items-center gap-2 pb-2">
          <Checkbox
            id={gradId}
            checked={value.isGradTransfer}
            onCheckedChange={(checked) =>
              set({ isGradTransfer: checked === true })
            }
          />
          <Label htmlFor={gradId}>Grad transfer</Label>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <OptionSelect
          label="Position"
          value={value.position}
          onChange={(position) => set({ position })}
          options={positionOptions(sportSlug)}
          className="w-56"
        />
        <TextField
          label="Height (in)"
          inputMode="numeric"
          className="w-24"
          value={value.heightIn}
          onChange={(heightIn) => set({ heightIn })}
        />
        <TextField
          label="Weight (lb)"
          inputMode="numeric"
          className="w-24"
          value={value.weightLb}
          onChange={(weightLb) => set({ weightLb })}
        />
      </div>
      <SourceFields
        value={value.source}
        onChange={(source) => set({ source })}
      />
    </div>
  );
}
