import { isValidPosition } from "@redshirt-sports/db/portal";
import type { PlayerSubmission } from "@redshirt-sports/db/queries";

import { type EntryValue, emptyEntry } from "@/components/portal/entry-fields";
import { EMPTY_SOURCE } from "@/components/portal/fields";
import type { BioValue } from "@/components/portal/new-player-form";

type Payload = Extract<
  NonNullable<PlayerSubmission["payload"]>,
  { type: "move" }
>;

/** `2026-01-15` as the form's `datetime-local` value, at noon so no zone shifts the day. */
const atNoon = (day: string) => `${day}T12:00`;

/**
 * The Add player form, started from a public submission. Runs in the form
 * (a client component): its inputs' empty values live in client modules. Only what they
 * told us is filled in; the editor still picks the school from the list and
 * checks the rest. Their link and who sent it go in the private source.
 */
export interface EntrySubmission {
  id: number;
  submitterRole: string;
  payload: Payload;
}

/** A number the form shows as text; absent stays blank. */
const asText = (value: number | undefined) =>
  value === undefined ? "" : String(value);

export function prefillFromSubmission(
  submission: EntrySubmission,
  sports: { id: string; slug: string }[],
  emptyBio: BioValue,
): { bio: BioValue; entry: EntryValue; espnLink: string } {
  const { payload } = submission;
  const sportId =
    sports.find((sport) => sport.slug === payload.sportSlug)?.id ??
    sports[0]?.id ??
    "";
  // A school they picked from our list arrives as its id, checked when they
  // sent it; a typed one is only a name for the editor to find or add.
  const entry = emptyEntry(sportId, {
    schoolId: payload.currentSchoolId ?? null,
    schoolName: payload.currentSchool,
    label: payload.currentSchool,
  });
  // Only an entry report dates the entry; a commitment happened later.
  const datesEntry = payload.move === "entered" || payload.move === "announced";
  return {
    bio: {
      ...emptyBio,
      firstName: payload.playerFirstName,
      lastName: payload.playerLastName,
      suffix: payload.playerSuffix ?? emptyBio.suffix,
      hometownCity: payload.hometownCity ?? emptyBio.hometownCity,
      hometownState: payload.hometownState ?? emptyBio.hometownState,
      highSchoolId: payload.highSchoolId ?? emptyBio.highSchoolId,
      highSchoolName: payload.highSchool ?? emptyBio.highSchoolName,
      hsGradYear: payload.hsGradYear
        ? String(payload.hsGradYear)
        : emptyBio.hsGradYear,
    },
    entry: {
      ...entry,
      enteredAt:
        datesEntry && payload.happenedOn
          ? atNoon(payload.happenedOn)
          : entry.enteredAt,
      staged: payload.move === "announced",
      classAtEntry: payload.classYear ?? "",
      eligibilityYears: asText(payload.eligibilityYears),
      isGradTransfer: payload.isGradTransfer ?? false,
      // Older submissions typed the position; only a code fills the picker.
      position:
        payload.position && isValidPosition(payload.sportSlug, payload.position)
          ? payload.position
          : "",
      heightIn: asText(payload.heightIn),
      weightLb: asText(payload.weightLb),
      source: {
        ...EMPTY_SOURCE,
        sourceType: "submission",
        sourceUrl: payload.link ?? "",
        sourceNote: `Submission #${submission.id} from a ${submission.submitterRole}`,
      },
    },
    espnLink: payload.espnUrl ?? "",
  };
}
