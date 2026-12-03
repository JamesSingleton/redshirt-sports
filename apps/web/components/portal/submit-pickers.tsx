"use client";

import { SearchPicker } from "@redshirt-sports/ui/components/search-picker";

import {
  type CollegeOption,
  type HighSchoolOption,
  searchColleges,
  searchHighSchoolList,
} from "@/actions/portal-school-search";

// The "report a move" form's school fields. Each searches one of our lists;
// a school that isn't on it is typed in as text for an editor to check.
// Nothing here adds a school to any list.

/** A school: picked from our list (an id), typed in (no id), or none. */
export interface PickedSchool {
  id: string;
  name: string;
}

function CollegeLogo({ school }: { school: CollegeOption }) {
  if (school.logoUrl) {
    return (
      <img
        src={school.logoUrl}
        alt=""
        width={20}
        height={20}
        className="size-5 shrink-0 object-contain"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="bg-muted text-muted-foreground flex size-5 shrink-0 items-center justify-center rounded-sm text-[0.6rem] font-semibold"
    >
      {school.name.slice(0, 2)}
    </span>
  );
}

const notListed = (query: string) => <>Not listed? Use &ldquo;{query}&rdquo;</>;

export function CollegePicker({
  label,
  value,
  onChange,
  optional = false,
  invalid,
  describedBy,
}: {
  label: string;
  value: PickedSchool;
  onChange: (value: PickedSchool) => void;
  /** Offers "None" once a school is set. */
  optional?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <SearchPicker<CollegeOption>
      label={label}
      valueLabel={value.name}
      selectedKey={value.id || null}
      placeholder="Search for a school"
      searchLabel="Search schools"
      className="w-full"
      load={searchColleges}
      itemKey={(school) => school.id}
      itemLabel={(school) => school.name}
      renderItem={(school) => (
        <>
          <CollegeLogo school={school} />
          <span className="truncate">{school.name}</span>
          {school.shortName && school.shortName !== school.name ? (
            <span className="text-muted-foreground shrink-0 text-xs">
              {school.shortName}
            </span>
          ) : null}
        </>
      )}
      onPick={(school) => onChange({ id: school.id, name: school.name })}
      renderCreate={notListed}
      onCreate={(query) => onChange({ id: "", name: query })}
      onClear={optional ? () => onChange({ id: "", name: "" }) : undefined}
      hint={
        value.name && !value.id
          ? "Not on our list yet. An editor will check it."
          : null
      }
      invalid={invalid}
      describedBy={describedBy}
    />
  );
}

const place = (school: { city: string | null; state: string | null }) =>
  [school.city, school.state].filter(Boolean).join(", ");

export function HighSchoolPicker({
  value,
  onChange,
  invalid,
  describedBy,
}: {
  value: PickedSchool;
  /** `school` is set when one was picked from the list, to fill the hometown. */
  onChange: (value: PickedSchool, school?: HighSchoolOption) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <SearchPicker<HighSchoolOption>
      label="High school (optional)"
      valueLabel={value.name}
      selectedKey={value.id || null}
      placeholder="Search for a high school"
      searchLabel="Search high schools"
      className="w-full"
      load={searchHighSchoolList}
      itemKey={(school) => String(school.id)}
      itemLabel={(school) => school.name}
      renderItem={(school) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{school.name}</span>
          {place(school) ? (
            <span className="text-muted-foreground truncate text-xs">
              {place(school)}
            </span>
          ) : null}
        </span>
      )}
      onPick={(school) =>
        onChange({ id: String(school.id), name: school.name }, school)
      }
      renderCreate={notListed}
      onCreate={(query) => onChange({ id: "", name: query })}
      onClear={() => onChange({ id: "", name: "" })}
      hint={
        value.name && !value.id
          ? "Not on our list yet. An editor will check it."
          : null
      }
      invalid={invalid}
      describedBy={describedBy}
    />
  );
}
