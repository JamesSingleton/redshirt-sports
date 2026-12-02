import type { RecruitmentEventType, RecruitmentStatus } from "./constants";

export interface RecruitmentEventInput {
  id: number;
  type: RecruitmentEventType;
  occurredAt: Date;
  schoolId: string | null;
  schoolName: string | null;
  /**
   * The linked school's own names (name, short name), when `schoolId` is set.
   * Only used to recognize the same school entered as free text elsewhere.
   */
  schoolNames?: readonly (string | null)[] | null;
  voidedAt?: Date | null;
}

export interface RecruitmentSchool {
  schoolId: string | null;
  schoolName: string | null;
}

interface RecruitmentOffer extends RecruitmentSchool {
  eventId: number;
  occurredAt: Date;
}

export interface RecruitmentState {
  /** Null until an `announced` or `entered` event exists. */
  status: RecruitmentStatus | null;
  statusAt: Date | null;
  /** Null while staged (`announced`), and for a staged player who never entered. */
  enteredAt: Date | null;
  /** Set while committed, signed, or enrolled. */
  destination: RecruitmentSchool | null;
  /** Set once the recruitment ends in `enrolled` or `withdrawn`. */
  closedAt: Date | null;
  offers: RecruitmentOffer[];
  /** Commit and sign events later undone by a decommit, for the wire's struck-through rows. */
  supersededEventIds: number[];
}

export class RecruitmentTransitionError extends Error {
  constructor(
    message: string,
    readonly eventId: number,
  ) {
    super(message);
    this.name = "RecruitmentTransitionError";
  }
}

/** A school as the reducer compares it: the known school's names ride along. */
type SchoolMatch = RecruitmentSchool & {
  schoolNames?: readonly (string | null)[] | null;
};

const normalizeName = (name: string | null | undefined) =>
  (name ?? "").trim().toLowerCase();

/**
 * Two ids compare by id, two free-text names by name. A known school and a
 * free-text name are the same school when the text is one of its names, so
 * "Ohio State" typed in by hand matches the linked Ohio State.
 */
function sameSchool(a: SchoolMatch, b: SchoolMatch) {
  if (a.schoolId && b.schoolId) return a.schoolId === b.schoolId;
  if (!a.schoolId && !b.schoolId) {
    return normalizeName(a.schoolName) === normalizeName(b.schoolName);
  }
  const [known, typed] = a.schoolId ? [a, b] : [b, a];
  const name = normalizeName(typed.schoolName);
  return (
    name !== "" &&
    (known.schoolNames ?? []).some((alias) => normalizeName(alias) === name)
  );
}

/** Keep the linked school when the same school arrives again as free text. */
function sameOrKnown(current: SchoolMatch | null, next: SchoolMatch) {
  return current?.schoolId && !next.schoolId ? current : next;
}

const toRecruitmentSchool = ({
  schoolId,
  schoolName,
}: SchoolMatch): RecruitmentSchool => ({ schoolId, schoolName });

/** Voided events dropped, oldest first; ties broken by id so the order is stable. */
function liveEventsInOrder<T extends RecruitmentEventInput>(
  events: readonly T[],
): T[] {
  return events
    .filter((event) => !event.voidedAt)
    .sort(
      (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || a.id - b.id,
    );
}

/**
 * The single source of truth for what a recruitment's events add up to.
 *
 * A recruitment opens with `entered` and stays open, through any number of
 * commit / decommit rounds, until the player enrolls somewhere or withdraws.
 * Offers, contact, and visits never change status. Throws on a sequence that cannot happen (commit
 * before entering, anything after the recruitment closed).
 *
 * A staged recruitment opens with `announced` instead: the player said they
 * will enter before the window opened. Only `entered` (they're in) or
 * `withdrew` (they changed their mind) can follow it.
 */
export function reduceRecruitment(
  events: readonly RecruitmentEventInput[],
): RecruitmentState {
  const state: RecruitmentState = {
    status: null,
    statusAt: null,
    enteredAt: null,
    destination: null,
    closedAt: null,
    offers: [],
    supersededEventIds: [],
  };
  /** Commit/sign events backing the current destination. */
  let pledgeEventIds: number[] = [];
  /** `state.destination` and the offering schools, with names for matching. */
  let destination: SchoolMatch | null = null;
  const offeredSchools: SchoolMatch[] = [];

  for (const event of liveEventsInOrder(events)) {
    const school: SchoolMatch = {
      schoolId: event.schoolId,
      schoolName: event.schoolName,
      schoolNames: event.schoolNames,
    };
    const fail = (message: string): never => {
      throw new RecruitmentTransitionError(message, event.id);
    };
    const setStatus = (status: RecruitmentStatus) => {
      state.status = status;
      state.statusAt = event.occurredAt;
    };

    if (state.closedAt) {
      fail(`Recruitment already ended as ${state.status}.`);
    }
    if (
      state.status === null &&
      event.type !== "entered" &&
      event.type !== "announced"
    ) {
      fail("A recruitment must start with the player entering.");
    }
    if (
      state.status === "announced" &&
      event.type !== "entered" &&
      event.type !== "withdrew"
    ) {
      fail("Player has only announced. Mark them entered first.");
    }

    switch (event.type) {
      case "announced":
        if (state.status !== null) fail("Player has already announced.");
        setStatus("announced");
        break;

      case "entered":
        if (state.status !== null && state.status !== "announced") {
          fail("Player has already entered.");
        }
        state.enteredAt = event.occurredAt;
        setStatus("entered");
        break;

      case "offered":
        if (offeredSchools.some((offer) => sameSchool(offer, school))) {
          fail("That school has already offered.");
        }
        offeredSchools.push(school);
        state.offers.push({
          eventId: event.id,
          occurredAt: event.occurredAt,
          ...toRecruitmentSchool(school),
        });
        break;

      // Contact and visits are reported interest: they never change status,
      // and a school can show up more than once.
      case "contacted":
      case "visit_scheduled":
      case "visited":
      case "coach_visit":
        break;

      case "committed":
        if (state.status !== "entered") {
          fail("Player must decommit before committing elsewhere.");
        }
        destination = school;
        state.destination = toRecruitmentSchool(destination);
        pledgeEventIds = [event.id];
        setStatus("committed");
        break;

      case "signed":
        if (state.status === "signed") fail("Player has already signed.");
        if (destination && !sameSchool(destination, school)) {
          fail("Player is committed to a different school.");
        }
        destination = sameOrKnown(destination, school);
        state.destination = toRecruitmentSchool(destination);
        pledgeEventIds.push(event.id);
        setStatus("signed");
        break;

      case "decommitted":
        if (!destination) fail("Player has no commitment to drop.");
        if (!sameSchool(destination as SchoolMatch, school)) {
          fail("Player is committed to a different school.");
        }
        state.supersededEventIds.push(...pledgeEventIds);
        pledgeEventIds = [];
        destination = null;
        state.destination = null;
        setStatus("entered");
        break;

      case "enrolled":
        if (destination && !sameSchool(destination, school)) {
          fail("Player is committed to a different school.");
        }
        destination = sameOrKnown(destination, school);
        state.destination = toRecruitmentSchool(destination);
        setStatus("enrolled");
        state.closedAt = event.occurredAt;
        break;

      case "withdrew":
        state.supersededEventIds.push(...pledgeEventIds);
        pledgeEventIds = [];
        destination = null;
        state.destination = null;
        setStatus("withdrawn");
        state.closedAt = event.occurredAt;
        break;
    }
  }

  return state;
}
