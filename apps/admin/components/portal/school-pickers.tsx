"use client";

import { SearchPicker } from "@redshirt-sports/ui/components/search-picker";

import { findHighSchools, findPortalSchools } from "@/actions/portal";

// ---------- Colleges ----------

export interface SchoolValue {
  schoolId: string | null;
  schoolName: string | null;
  /** What the field shows. */
  label: string;
}

export const EMPTY_SCHOOL: SchoolValue = {
  schoolId: null,
  schoolName: null,
  label: "",
};

type College = Awaited<ReturnType<typeof findPortalSchools>>[number];

function CollegeLogo({ school }: { school: College }) {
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
      {(school.abbreviation ?? school.name ?? "?").slice(0, 2)}
    </span>
  );
}

/**
 * A college from our schools, or a typed name for one we don't have (it
 * shows with a generic crest). The typed option comes last.
 */
export function SchoolPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: SchoolValue;
  onChange: (value: SchoolValue) => void;
}) {
  return (
    <SearchPicker<College>
      label={label}
      valueLabel={value.label}
      selectedKey={value.schoolId}
      placeholder="Pick a school"
      searchLabel="Search schools"
      load={findPortalSchools}
      itemKey={(school) => school.id}
      itemLabel={(school) => school.name ?? school.shortName ?? school.id}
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
      onPick={(school) =>
        onChange({
          schoolId: school.id,
          schoolName: null,
          label: school.name ?? school.shortName ?? school.id,
        })
      }
      renderCreate={(query) => <>Use “{query}” (not in our schools)</>}
      onCreate={(query) =>
        onChange({ schoolId: null, schoolName: query, label: query })
      }
      hint={
        value.schoolId === null && value.schoolName
          ? "Not in our schools; shows with a generic crest."
          : null
      }
    />
  );
}

// ---------- High schools ----------

export interface HighSchoolValue {
  /** A school on the list; null for none, or a new one typed in. */
  highSchoolId: number | null;
  /** Its name, or the typed name to add to the list on save. */
  highSchoolName: string;
}

type HighSchool = Awaited<ReturnType<typeof findHighSchools>>[number];

function place(school: { city: string | null; state: string | null }) {
  return [school.city, school.state].filter(Boolean).join(", ");
}

/**
 * A high school from the managed list. A school that isn't on it is typed in
 * and added when the player is saved, in the player's hometown.
 */
export function HighSchoolPicker({
  value,
  onChange,
  hometown,
}: {
  value: HighSchoolValue;
  /** `school` is set when one was picked from the list, to fill the hometown. */
  onChange: (value: HighSchoolValue, school?: HighSchool) => void;
  /** Where a new school is added, shown on the "Add" option. */
  hometown: { city: string; state: string };
}) {
  const where = place({
    city: hometown.city.trim() || null,
    state: hometown.state.trim() || null,
  });
  const isNew = value.highSchoolId === null && value.highSchoolName !== "";
  return (
    <SearchPicker<HighSchool>
      label="High school"
      valueLabel={value.highSchoolName}
      selectedKey={
        value.highSchoolId === null ? null : String(value.highSchoolId)
      }
      placeholder="Pick a high school"
      searchLabel="Search high schools"
      load={findHighSchools}
      itemKey={(school) => String(school.id)}
      itemLabel={(school) => school.name}
      renderItem={(school) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{school.name}</span>
          <span className="text-muted-foreground truncate text-xs">
            {[
              place(school),
              `${school.players} player${school.players === 1 ? "" : "s"}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      )}
      onPick={(school) =>
        onChange(
          { highSchoolId: school.id, highSchoolName: school.name },
          school,
        )
      }
      renderCreate={(query) => (
        <>
          Add “{query}”{where ? ` (${where})` : ""}
        </>
      )}
      onCreate={(query) =>
        onChange({ highSchoolId: null, highSchoolName: query })
      }
      onClear={() => onChange({ highSchoolId: null, highSchoolName: "" })}
      hint={
        isNew
          ? `New: added to the high schools list when you save${where ? `, in ${where}` : ""}.`
          : null
      }
    />
  );
}
