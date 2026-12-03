"use client";

import { useAsyncOptions } from "@redshirt-sports/ui/components/autocomplete";
import {
  Combobox,
  ComboboxContent,
  ComboboxCreate,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxSearch,
  ComboboxStatus,
  ComboboxTrigger,
} from "@redshirt-sports/ui/components/combobox";
import { cn } from "@redshirt-sports/ui/lib/utils";
import { ChevronsUpDown, Plus } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

const NONE = "__none";

/**
 * A button that opens a server search, the shape every school picker here
 * shares: results as the admin types, and a last option that takes what was
 * typed when it isn't on the list.
 */
export function SearchPicker<T>({
  label,
  valueLabel,
  selectedKey,
  placeholder,
  searchLabel,
  load,
  itemKey,
  itemLabel,
  renderItem,
  onPick,
  renderCreate,
  onCreate,
  onClear,
  hint,
  className,
  invalid,
  describedBy,
}: {
  label: string;
  /** What the button shows; empty shows the placeholder. */
  valueLabel: string;
  selectedKey: string | null;
  placeholder: string;
  searchLabel: string;
  load: (query: string) => Promise<T[]>;
  itemKey: (item: T) => string;
  itemLabel: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  onPick: (item: T) => void;
  /** The last option, for what was typed; leave both out for none. */
  renderCreate?: (query: string) => ReactNode;
  onCreate?: (query: string) => void;
  /** Offers "None" while a value is set. */
  onClear?: () => void;
  hint?: ReactNode;
  className?: string;
  /** Marks the button invalid, for a form that found a problem. */
  invalid?: boolean;
  /** Ids of an error or hint to read with the button. */
  describedBy?: string;
}) {
  const labelId = useId();
  const valueId = useId();
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState("");
  const results = useAsyncOptions((text: string) => load(text.trim()), {
    minLength: 2,
  });
  const search = (text: string) => {
    setQuery(text);
    results.setQuery(text);
  };
  const typed = query.trim();

  return (
    <div className="flex flex-col gap-1.5">
      <Combobox
        value={selectedKey}
        onValueChange={(key) => {
          if (key === NONE) return onClear?.();
          const item = results.items.find((found) => itemKey(found) === key);
          if (item) onPick(item);
        }}
        query={query}
        onQueryChange={search}
        onOpenChange={(open) => open && search("")}
        onOpenChangeComplete={(open) => !open && button?.focus()}
        filter={false}
        status={results.status}
        presentation="auto"
      >
        {/* The trigger reads as "Leaving, Montana": field, then value. */}
        <span id={labelId} className="text-sm leading-none font-medium">
          {label}
        </span>
        <ComboboxTrigger
          ref={setButton}
          aria-labelledby={`${labelId} ${valueId}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn("w-64 font-normal", className)}
        >
          <span
            id={valueId}
            className={cn("truncate", !valueLabel && "text-muted-foreground")}
          >
            {valueLabel || placeholder}
          </span>
          <ChevronsUpDown className="opacity-50" aria-hidden />
        </ComboboxTrigger>
        <ComboboxContent
          anchor={button}
          className="w-96 max-w-[calc(100vw-2rem)]"
        >
          <ComboboxSearch
            autoFocus
            aria-label={searchLabel}
            placeholder={searchLabel}
          />
          <ComboboxStatus>
            {(state) =>
              state.status === "error"
                ? "Couldn't search. Try again."
                : state.loading
                  ? "Searching…"
                  : typed.length < 2
                    ? "Type at least two letters."
                    : null
            }
          </ComboboxStatus>
          <ComboboxList>
            {onClear && selectedKey !== null && typed.length === 0 ? (
              <ComboboxItem value={NONE} label="None">
                <span className="text-muted-foreground">None</span>
              </ComboboxItem>
            ) : null}
            {typed.length >= 2
              ? results.items.map((item) => (
                  <ComboboxItem
                    key={itemKey(item)}
                    value={itemKey(item)}
                    label={itemLabel(item)}
                  >
                    {renderItem(item)}
                  </ComboboxItem>
                ))
              : null}
            {renderCreate && onCreate ? (
              <ComboboxCreate minLength={2} onCreate={onCreate}>
                {(state) => (
                  <>
                    <Plus aria-hidden />
                    <span className="truncate">
                      {renderCreate(state.query)}
                    </span>
                  </>
                )}
              </ComboboxCreate>
            ) : null}
          </ComboboxList>
          <ComboboxEmpty>
            {(state) =>
              state.empty && !state.loading && typed.length >= 2
                ? "No match."
                : null
            }
          </ComboboxEmpty>
        </ComboboxContent>
      </Combobox>
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}
