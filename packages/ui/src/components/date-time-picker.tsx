"use client";

import { Button, buttonVariants } from "@redshirt-sports/ui/components/button";
import { Calendar } from "@redshirt-sports/ui/components/calendar";
import { Input } from "@redshirt-sports/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@redshirt-sports/ui/components/popover";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { format } from "date-fns";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { type ComponentProps, useState } from "react";

/*
 * shadcn's date-and-time picker composition: a Calendar in a Popover for the
 * day and a time Input beside it. The value is a zone-free wall-clock string
 * ("2026-11-28T14:00", the `datetime-local` format), so the caller decides
 * which time zone it means.
 */

function parseDay(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

function dayLabel(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return format(new Date(year!, month! - 1, date!), "EEE, MMM d");
}

type DayPopoverProps = {
  day: string | null;
  onPick: (day: string | null) => void;
  label: string;
  disabled?: boolean;
  /** Earliest and latest days that can be picked, "2026-11-28". */
  min?: string;
  max?: string;
  /** Extra props for the trigger, such as `aria-invalid`. */
  triggerProps?: ComponentProps<typeof PopoverTrigger>;
};

function DayPopover({
  day,
  onPick,
  label,
  disabled,
  min,
  max,
  triggerProps,
}: DayPopoverProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        {...triggerProps}
        aria-label={label}
        disabled={disabled}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "w-36 justify-between font-normal",
          !day && "text-muted-foreground",
          "aria-invalid:border-destructive",
        )}
      >
        {day ? dayLabel(day) : "Pick a date"}
        <ChevronDownIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="w-auto overflow-hidden p-0" align="start">
        <Calendar
          value={day}
          min={min}
          max={max}
          onValueChange={(next) => {
            setOpen(false);
            onPick(typeof next === "string" ? next : null);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function ClearButton({
  label,
  disabled,
  onClear,
}: {
  label: string;
  disabled?: boolean;
  onClear: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Clear ${label.toLowerCase()}`}
      disabled={disabled}
      onClick={onClear}
    >
      <XIcon aria-hidden="true" />
    </Button>
  );
}

type DatePickerProps = {
  /** A calendar day, "2026-11-28". */
  value: string | null;
  onChange: (value: string | null) => void;
  label?: string;
  /** Show a button that empties the value. */
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  /** Earliest and latest days that can be picked, "2026-11-28". */
  min?: string;
  max?: string;
  /** Extra props for the button that opens the calendar, such as `aria-invalid`. */
  triggerProps?: ComponentProps<typeof PopoverTrigger>;
};

/** shadcn's date picker: a Calendar in a Popover. */
export function DatePicker({
  value,
  onChange,
  label = "Date",
  clearable = true,
  disabled,
  className,
  min,
  max,
  triggerProps,
}: DatePickerProps) {
  const day = parseDay(value);
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <DayPopover
        day={day}
        min={min}
        max={max}
        triggerProps={triggerProps}
        // Clicking the picked day again deselects it; a required field keeps it.
        onPick={(next) => (next || clearable ? onChange(next) : undefined)}
        label={label}
        disabled={disabled}
      />
      {clearable && day ? (
        <ClearButton
          label={label}
          disabled={disabled}
          onClear={() => onChange(null)}
        />
      ) : null}
    </div>
  );
}

type DateTimePickerProps = {
  value: string | null;
  onChange: (value: string | null) => void;
  /** Used when a day is picked before a time. */
  defaultTime?: string;
  dateLabel?: string;
  timeLabel?: string;
  /** Show a button that empties the value. */
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
};

export function DateTimePicker({
  value,
  onChange,
  defaultTime = "12:00",
  dateLabel = "Date",
  timeLabel = "Time",
  clearable = true,
  disabled,
  className,
}: DateTimePickerProps) {
  const day = parseDay(value);
  const time = value?.slice(11, 16) || "";

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <DayPopover
        day={day}
        label={dateLabel}
        disabled={disabled}
        onPick={(next) => {
          if (next) onChange(`${next}T${time || defaultTime}`);
          else if (clearable) onChange(null);
        }}
      />
      <Input
        type="time"
        aria-label={timeLabel}
        disabled={disabled || !day}
        value={time}
        onChange={(event) => {
          if (day && event.target.value) {
            onChange(`${day}T${event.target.value}`);
          }
        }}
        className="w-28 appearance-none bg-background [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
      />
      {clearable && day ? (
        <ClearButton
          label={dateLabel}
          disabled={disabled}
          onClear={() => onChange(null)}
        />
      ) : null}
    </div>
  );
}
