"use client";

import { cn, type WithClassName } from "@redshirt-sports/ui/lib/utils";
import {
  RadioGroup as RadioGroupPrimitive,
  RadioIndicator as RadioIndicatorPrimitive,
  Radio as RadioPrimitive,
} from "@ui-sdk/react/radio";
import type { ComponentProps, ReactNode } from "react";

function RadioGroup({
  className,
  ...props
}: WithClassName<ComponentProps<typeof RadioGroupPrimitive>>) {
  return (
    <RadioGroupPrimitive className={cn("grid gap-3", className)} {...props} />
  );
}

function Radio({
  className,
  ...props
}: WithClassName<Omit<ComponentProps<typeof RadioPrimitive>, "children">>) {
  return (
    <RadioPrimitive
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full border border-input shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive data-checked:border-primary data-disabled:cursor-not-allowed data-disabled:opacity-50 dark:bg-input/30",
        className,
      )}
      {...props}
    >
      <RadioIndicatorPrimitive className="size-2 rounded-full bg-primary" />
    </RadioPrimitive>
  );
}

/**
 * One option as a card: click anywhere on it to choose it. The card's
 * border and tint follow the radio inside it.
 */
function ChoiceCard({
  value,
  label,
  description,
  icon,
  className,
}: {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <label
      data-slot="choice-card"
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-4 text-sm shadow-xs transition-colors hover:bg-accent/50 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 has-data-checked:border-primary has-data-checked:bg-primary/5 has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50",
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden
          className="mt-0.5 shrink-0 text-muted-foreground [&_svg]:size-5"
        >
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-medium leading-snug">{label}</span>
        {description ? (
          <span className="text-xs text-muted-foreground">{description}</span>
        ) : null}
      </span>
      <Radio value={value} className="mt-0.5" />
    </label>
  );
}

export { ChoiceCard, Radio, RadioGroup };
