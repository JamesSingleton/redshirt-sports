"use client";

import {
  EVENT_SOURCE_TYPES,
  POSITIONS_BY_SPORT,
} from "@redshirt-sports/db/portal";
import {
  DatePicker,
  DateTimePicker,
} from "@redshirt-sports/ui/components/date-time-picker";
import { Input } from "@redshirt-sports/ui/components/input";
import { Label } from "@redshirt-sports/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@redshirt-sports/ui/components/select";
import { whenSelected } from "@redshirt-sports/ui/lib/utils";
import { useId } from "react";

import { SOURCE_LABELS } from "@/components/portal/labels";

export {
  EVENT_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
} from "@/components/portal/labels";
export {
  EMPTY_SCHOOL,
  HighSchoolPicker,
  type HighSchoolValue,
  SchoolPicker,
  type SchoolValue,
} from "@/components/portal/school-pickers";

/** The cycle a move belongs to: the season the player would next play. */
export function defaultCycleYear(now = new Date()) {
  return now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
}

/** `datetime-local` value for now, in the browser's time zone. */
export function localNow(now = new Date()) {
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
}

/** A `datetime-local` value (browser time) as an ISO instant for the server. */
export function localToIso(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

const NONE = "__none";

export function OptionSelect({
  label,
  value,
  onChange,
  options,
  placeholder = "Not set",
  allowNone = true,
  className = "w-44",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  placeholder?: string;
  allowNone?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value || (allowNone ? NONE : undefined)}
        onValueChange={whenSelected((next: string) =>
          onChange(next === NONE ? "" : next),
        )}
      >
        <SelectTrigger id={id} className={className}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {allowNone ? (
            <SelectItem value={NONE}>{placeholder}</SelectItem>
          ) : null}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  className = "w-44",
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange">) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        className={className}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...props}
      />
    </div>
  );
}

/** A required day and time, as a `datetime-local` value in browser time. */
export function DateTimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1.5">
      <span id={id} className="text-sm leading-none font-medium">
        {label}
      </span>
      <DateTimePicker
        value={value || null}
        onChange={(next) => onChange(next ?? "")}
        defaultTime={value.slice(11, 16) || "12:00"}
        dateLabel={`${label} date`}
        timeLabel={`${label} time`}
        clearable={false}
      />
    </div>
  );
}

/** An optional calendar day, "2026-11-28", or "" when not set. */
export function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1.5">
      <span id={id} className="text-sm leading-none font-medium">
        {label}
      </span>
      <DatePicker
        value={value || null}
        onChange={(next) => onChange(next ?? "")}
        label={label}
      />
    </div>
  );
}

export interface SourceValue {
  sourceType: string;
  sourceUrl: string;
  sourceNote: string;
}

export const EMPTY_SOURCE: SourceValue = {
  sourceType: "",
  sourceUrl: "",
  sourceNote: "",
};

export function sourcePayload(source: SourceValue) {
  return {
    sourceType: source.sourceType || null,
    sourceUrl: source.sourceUrl || null,
    sourceNote: source.sourceNote || null,
  };
}

/**
 * Where we heard it. Private: never published. Articles reach the player's
 * page when an editor tags the player on the article in Studio.
 */
export function SourceFields({
  value,
  onChange,
}: {
  value: SourceValue;
  onChange: (value: SourceValue) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <OptionSelect
        label="Source (private)"
        value={value.sourceType}
        onChange={(sourceType) => onChange({ ...value, sourceType })}
        options={EVENT_SOURCE_TYPES.map((type) => ({
          value: type,
          label: SOURCE_LABELS[type],
        }))}
      />
      <TextField
        label="Link (optional)"
        type="url"
        placeholder="https://"
        className="w-64"
        value={value.sourceUrl}
        onChange={(sourceUrl) => onChange({ ...value, sourceUrl })}
      />
      <TextField
        label="Note (optional)"
        className="w-64"
        value={value.sourceNote}
        onChange={(sourceNote) => onChange({ ...value, sourceNote })}
      />
    </div>
  );
}

export function positionOptions(sportSlug: string | undefined) {
  return (POSITIONS_BY_SPORT[sportSlug ?? ""] ?? []).map((position) => ({
    value: position.code,
    label: `${position.code} · ${position.label}`,
  }));
}
