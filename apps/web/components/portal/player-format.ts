import {
  FILM_KIND_LABELS,
  FILM_SITE_LABELS,
  POSITIONS_BY_SPORT,
  type PortalPlayerData,
  type PortalWireData,
  type PublishedFilm,
  type PublishedPlayerDoc,
  type PublishedRecruitment,
  type PublishedWireRow,
  playerClassLabel,
  playerPath,
  VISIT_TYPE_LABELS,
  type VisitType,
} from "@redshirt-sports/db/portal";
import type { Person, ProfilePage, WithContext } from "schema-dts";

import {
  EMPTY_FILTERS,
  filtersToSearch,
  formatClass,
  formatSize,
  formatWireDate,
  groupWirePlayers,
  playerName,
  playerOrigin,
  portalSportLabel,
  schoolView,
  type WireFilters,
  type WireSchoolView,
} from "@/components/portal/wire-format";
import { absoluteUrl } from "@/lib/page-json-ld";
import { portalWirePath } from "@/lib/portal-data";
import { sportNavLabel } from "@/lib/sport-nav";

export type PlayerSport = PublishedPlayerDoc["sports"][number];
export type PlayerEvent = PublishedRecruitment["events"][number];
type PlayerEnrollment = PlayerSport["enrollments"][number];

/** Sports with the most recent portal activity first; sports without any keep their order. */
export function sportsByActivity(doc: PublishedPlayerDoc): PlayerSport[] {
  const latest = (sport: PlayerSport) =>
    sport.recruitments[0] ? Date.parse(sport.recruitments[0].statusAt) : 0;
  return [...doc.sports].sort((a, b) => latest(b) - latest(a));
}

/** The school the player is at now: the enrollment with no end year. */
export function currentEnrollment(sport: PlayerSport) {
  return sport.enrollments.find((enrollment) => !enrollment.endYear) ?? null;
}

/** 2023–25, 2025– while there, or 2024 for one year. */
export function enrollmentYears(enrollment: {
  startYear: number;
  endYear?: number;
}) {
  if (!enrollment.endYear) return `${enrollment.startYear}–`;
  return enrollment.endYear === enrollment.startYear
    ? String(enrollment.startYear)
    : `${enrollment.startYear}–${String(enrollment.endYear).slice(-2)}`;
}

type Schools = Pick<PortalPlayerData, "schools">;

const nameOf = (
  data: Schools,
  place: { schoolId?: string; schoolName?: string } | undefined,
) => schoolView(data, place)?.name ?? "an undisclosed school";

/** One line of portal history. */
export function eventText(data: Schools, event: PlayerEvent) {
  switch (event.type) {
    case "entered":
      return "Entered the transfer portal";
    case "committed":
      return `Committed to ${nameOf(data, event)}`;
    case "decommitted":
      return `Decommitted from ${nameOf(data, event)}`;
    case "signed":
      return `Signed with ${nameOf(data, event)}`;
    case "enrolled":
      return `Enrolled at ${nameOf(data, event)}`;
    case "withdrew":
      return "Withdrew from the transfer portal";
    default:
      return "Offered";
  }
}

export function playerFullName(doc: PublishedPlayerDoc) {
  return playerName(doc);
}

export function playerHometown(doc: PublishedPlayerDoc) {
  return playerOrigin(doc);
}

export function playerPageTitle(
  doc: PublishedPlayerDoc,
  sport: PlayerSport | undefined,
) {
  const name = playerFullName(doc);
  const profile = isHighSchool(sport?.recruitments[0])
    ? "Recruiting Profile"
    : "Transfer Portal Profile";
  return sport
    ? `${name} ${sportNavLabel(sport.sportSlug, sport.sportSlug)} ${profile}`
    : `${name} ${profile}`;
}

/**
 * "Jalen Brooks, a QB from Sentinel (Missoula, MT), committed to Idaho from
 * Montana in the 2026 transfer portal." Shared by the metadata and JSON-LD.
 */
export function playerPageDescription(data: PortalPlayerData) {
  const { doc } = data;
  const [sport] = sportsByActivity(doc);
  const name = playerFullName(doc);
  const from = playerHometown(doc);
  const who = [name, sport?.position ? `a ${sport.position}` : null]
    .filter(Boolean)
    .join(", ");
  const intro = from ? `${who} from ${from}` : who;
  const recruitment = sport?.recruitments[0];
  if (!recruitment) {
    return `${intro}: transfer portal history, offers, and college career on Redshirt Sports.`;
  }
  if (isHighSchool(recruitment)) {
    const year = recruitment.cycleYear;
    const move =
      recruitment.status === "entered" || recruitment.status === "withdrawn"
        ? `is an uncommitted class of ${year} recruit`
        : `${MOVE_VERBS[recruitment.status]} ${nameOf(data, recruitment.destination)} in the class of ${year}`;
    return `${intro}, ${move}. Offers, visits, and recruiting history.`;
  }
  const origin = nameOf(data, recruitment.origin);
  const year = recruitment.cycleYear;
  const verb = MOVE_VERBS[recruitment.status];
  const move =
    recruitment.status === "announced"
      ? `announced they'll enter the ${year} transfer portal from ${origin}`
      : recruitment.status === "entered"
        ? `entered the ${year} transfer portal from ${origin}`
        : recruitment.status === "withdrawn"
          ? `withdrew from the ${year} transfer portal and returned to ${origin}`
          : `${verb} ${nameOf(data, recruitment.destination)} from ${origin} in the ${year} transfer portal`;
  return `${intro}, ${move}. Full portal history, offers, and college career.`;
}

const MOVE_VERBS: Record<string, string> = {
  committed: "committed to",
  signed: "signed with",
  enrolled: "enrolled at",
};

/** ProfilePage with the player as a Person: name, hometown, size, schools. */
export function playerJsonLd(
  data: PortalPlayerData,
  path: string,
  breadcrumbs: { name: string; path: string }[],
): WithContext<ProfilePage> {
  const { doc } = data;
  const [sport] = sportsByActivity(doc);
  const url = absoluteUrl(path);
  const current = sport ? currentEnrollment(sport) : null;
  const currentName = current ? schoolView(data, current)?.name : undefined;
  const pastSchools = (sport?.enrollments ?? [])
    .filter((enrollment) => enrollment.endYear)
    .map((enrollment) => schoolView(data, enrollment)?.name)
    .filter((name): name is string => Boolean(name));
  const alumniOf = [
    ...(doc.highSchoolName ? [doc.highSchoolName] : []),
    ...pastSchools,
  ].map((name) => ({ "@type": "EducationalOrganization" as const, name }));
  const town = [doc.hometownCity, doc.hometownState].filter(Boolean).join(", ");

  const person: Person = {
    "@type": "Person",
    "@id": `${url}#person`,
    name: playerFullName(doc),
    givenName: doc.firstName,
    familyName: doc.lastName,
    url,
    ...(town ? { homeLocation: { "@type": "Place", name: town } } : {}),
    ...(sport?.heightIn
      ? {
          height: {
            "@type": "QuantitativeValue",
            value: sport.heightIn,
            unitCode: "INH",
          },
        }
      : {}),
    ...(sport?.weightLb
      ? {
          weight: {
            "@type": "QuantitativeValue",
            value: sport.weightLb,
            unitCode: "LBR",
          },
        }
      : {}),
    ...(sport?.position ? { jobTitle: sport.position } : {}),
    ...(alumniOf.length ? { alumniOf } : {}),
    ...(currentName && sport
      ? {
          memberOf: {
            "@type": "SportsTeam",
            name: `${currentName} ${portalSportLabel(sport.sportSlug)}`,
          },
        }
      : {}),
  };

  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${url}#webpage`,
    url,
    name: playerPageTitle(doc, sport),
    description: playerPageDescription(data),
    dateModified: data.publishedAt,
    inLanguage: "en-US",
    isPartOf: { "@type": "WebSite", "@id": `${absoluteUrl("/")}#website` },
    mainEntity: person,
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: absoluteUrl(crumb.path),
      })),
    },
  };
}

// ---------- Profile header and modules ----------

type Place = { schoolId?: string; schoolName?: string };

const samePlace = (a: Place | undefined, b: Place | undefined) =>
  Boolean(
    a &&
      b &&
      (a.schoolId
        ? a.schoolId === b.schoolId
        : a.schoolName !== undefined && a.schoolName === b.schoolName),
  );

/** QB → Quarterback, for the sport. */
export function positionLabel(sportSlug: string, code: string | undefined) {
  if (!code) return null;
  return (
    POSITIONS_BY_SPORT[sportSlug]?.find((position) => position.code === code)
      ?.label ?? null
  );
}

/** Plurals that aren't the label plus "s". */
const POSITION_PLURALS: Record<string, string> = {
  Safety: "safeties",
  "Defensive line": "defensive linemen",
  "Offensive line": "offensive linemen",
  "Interior offensive line": "interior offensive linemen",
  Edge: "edge rushers",
};

/**
 * "safeties", "wide receivers", "point guards": the position spelled out, as
 * a group. Codes can read wrong as words (S → "Ss"), so a code we don't know
 * becomes "S players".
 */
export function positionPlural(sportSlug: string, code: string) {
  const label = positionLabel(sportSlug, code);
  if (!label) return `${code} players`;
  return POSITION_PLURALS[label] ?? `${label.toLowerCase()}s`;
}

type MoveTarget =
  | { kind: "school"; view: WireSchoolView | null }
  | { kind: "undecided" }
  | { kind: "returning"; name: string };

export interface MoveCard {
  labels: [string, string];
  from: WireSchoolView | null;
  /** Shown instead of "Undisclosed" when `from` isn't a school we have: a high school. */
  fromName?: string;
  to: MoveTarget;
  status: PublishedRecruitment["status"];
  /** The pill's word when it isn't the tracker's: "Uncommitted" for a recruit. */
  statusLabel?: string;
  /** "Committed Oct 12, 2026". */
  statusLine: string;
  /** What the status line doesn't say: when they entered, and the transfer type. */
  details: string[];
}

const STATUS_VERBS: Record<PublishedRecruitment["status"], string> = {
  announced: "Announced",
  entered: "Entered",
  committed: "Committed",
  signed: "Signed",
  enrolled: "Enrolled",
  withdrawn: "Withdrew",
};

/** The header's previous school → next school card. */
export function moveCard(
  data: PortalPlayerData,
  recruitment: PublishedRecruitment,
): MoveCard {
  const statusLine = `${STATUS_VERBS[recruitment.status]} ${formatWireDate(recruitment.statusAt)}`;
  if (isHighSchool(recruitment)) {
    // A recruit leaves a high school, not a college: no transfer type, and
    // a withdrawal just means uncommitted again.
    const decided =
      recruitment.status !== "entered" &&
      recruitment.status !== "withdrawn" &&
      recruitment.destination;
    return {
      labels: ["High school", "College"],
      from: null,
      fromName: data.doc.highSchoolName ?? "High school",
      to: decided
        ? { kind: "school", view: schoolView(data, recruitment.destination) }
        : { kind: "undecided" },
      status: recruitment.status,
      // "Entered" is the portal's word: a recruit is uncommitted.
      ...(recruitment.status === "entered"
        ? { statusLabel: "Uncommitted" }
        : {}),
      statusLine:
        recruitment.status === "entered"
          ? `Recruiting since ${formatWireDate(recruitment.enteredAt ?? recruitment.statusAt)}`
          : statusLine,
      details: [`Class of ${recruitment.cycleYear}`],
    };
  }
  const from = schoolView(data, recruitment.origin);
  const details = [
    recruitment.enteredAt && recruitment.status !== "entered"
      ? `Entered ${formatWireDate(recruitment.enteredAt)}`
      : null,
    recruitment.isGradTransfer ? "Graduate transfer" : "Undergraduate transfer",
  ].filter((detail): detail is string => detail !== null);
  const base = {
    from,
    status: recruitment.status,
    statusLine,
    details,
  };
  if (recruitment.status === "withdrawn") {
    return {
      ...base,
      labels: ["Previous school", "Next school"],
      to: { kind: "returning", name: from?.name ?? "previous school" },
    };
  }
  if (
    recruitment.status === "announced" ||
    recruitment.status === "entered" ||
    !recruitment.destination
  ) {
    return {
      ...base,
      labels: ["Previous school", "Next school"],
      to: { kind: "undecided" },
    };
  }
  return {
    ...base,
    labels: ["Previous school", "New school"],
    to: { kind: "school", view: schoolView(data, recruitment.destination) },
  };
}

export type JourneyEventKind =
  | "portal"
  | "commit"
  | "decommit"
  | "sign"
  | "enroll"
  | "withdraw";

interface JourneyEvent {
  id: number;
  kind: JourneyEventKind;
  label: string;
  date: string;
  superseded: boolean;
}

export interface JourneyStop {
  key: string;
  kind: "next" | "school" | "high-school";
  view: WireSchoolView | null;
  name: string;
  line: string | null;
  years: string | null;
  status?: PublishedRecruitment["status"];
  /** The pill's word when it isn't the tracker's. */
  statusLabel?: string;
  events: JourneyEvent[];
}

const EVENT_KINDS: Partial<Record<PlayerEvent["type"], JourneyEventKind>> = {
  entered: "portal",
  committed: "commit",
  decommitted: "decommit",
  signed: "sign",
  enrolled: "enroll",
  withdrew: "withdraw",
};

/** Commit, sign, and enroll at the school they ended up at: the arrival, not the departure. */
function isArrival(recruitment: PublishedRecruitment, event: PlayerEvent) {
  return (
    !event.superseded &&
    (event.type === "committed" ||
      event.type === "signed" ||
      event.type === "enrolled") &&
    samePlace(event, recruitment.destination)
  );
}

const ARRIVAL_LABELS: Partial<Record<PlayerEvent["type"], string>> = {
  committed: "Committed",
  signed: "Signed",
  enrolled: "Enrolled",
};

function journeyEvent(
  data: Schools,
  event: PlayerEvent,
  arrival: boolean,
  highSchool = false,
): JourneyEvent[] {
  const kind = EVENT_KINDS[event.type];
  if (!kind) return [];
  // A recruitment opening isn't a move: the high school stop says it all.
  if (highSchool && kind === "portal") return [];
  const label = arrival
    ? (ARRIVAL_LABELS[event.type] as string)
    : kind === "portal"
      ? "Entered portal"
      : kind === "withdraw"
        ? highSchool
          ? "Stopped being recruited"
          : "Withdrew from portal"
        : eventText(data, event);
  return [
    {
      id: event.id,
      kind,
      label,
      date: formatWireDate(event.occurredAt),
      superseded: event.superseded,
    },
  ];
}

/** Moves that took them out of a school: entering, dropped commitments, withdrawing. */
const departureEvents = (data: Schools, recruitment: PublishedRecruitment) =>
  recruitment.events.flatMap((event) =>
    isArrival(recruitment, event)
      ? []
      : journeyEvent(data, event, false, isHighSchool(recruitment)),
  );

/** How they got to the school: committed, signed, enrolled. */
const arrivalEvents = (data: Schools, recruitment: PublishedRecruitment) =>
  recruitment.events.flatMap((event) =>
    isArrival(recruitment, event)
      ? journeyEvent(data, event, true, isHighSchool(recruitment))
      : [],
  );

/** Whether a recruitment's cycle falls in an enrollment: a stint ending in 2023 is left in the 2024 cycle. */
const leftDuring = (
  recruitment: PublishedRecruitment,
  enrollment: PlayerEnrollment,
) =>
  samePlace(recruitment.origin, enrollment) &&
  recruitment.cycleYear >= enrollment.startYear &&
  (!enrollment.endYear || recruitment.cycleYear <= enrollment.endYear + 1);

/** Whether a recruitment brought them to an enrollment. */
const arrivedAt = (
  recruitment: PublishedRecruitment,
  enrollment: PlayerEnrollment,
) =>
  recruitment.status === "enrolled" &&
  samePlace(recruitment.destination, enrollment) &&
  Math.abs(enrollment.startYear - recruitment.cycleYear) <= 1;

/**
 * Every stop, newest first: the school they're headed to (or "Undecided"),
 * then each college. A school lists how they arrived (committed, signed,
 * enrolled) and how they left (entered the portal, dropped commitments,
 * withdrew), then high school closes the list.
 */
export function journeyStops(
  data: PortalPlayerData,
  sport: PlayerSport,
): JourneyStop[] {
  const stops: JourneyStop[] = [];
  const latest = sport.recruitments[0];
  if (latest?.status === "announced") {
    stops.push({
      key: "next",
      kind: "next",
      view: null,
      name: "Undecided",
      line: `Announced ${formatWireDate(latest.statusAt)} they'll enter the portal · not in yet`,
      years: null,
      status: "announced",
      events: [],
    });
  } else if (latest?.status === "entered") {
    stops.push({
      key: "next",
      kind: "next",
      view: null,
      name: "Undecided",
      line: isHighSchool(latest)
        ? `Class of ${latest.cycleYear} · no commitment reported`
        : `In the portal since ${formatWireDate(latest.enteredAt ?? latest.statusAt)} · no commitment reported`,
      years: null,
      status: "entered",
      ...(isHighSchool(latest) ? { statusLabel: "Uncommitted" } : {}),
      events: [],
    });
  } else if (
    latest &&
    (latest.status === "committed" || latest.status === "signed") &&
    latest.destination
  ) {
    const view = schoolView(data, latest.destination);
    stops.push({
      key: "next",
      kind: "next",
      view,
      name: view?.name ?? "Undisclosed school",
      line: "Next school",
      years: `${latest.cycleYear}–`,
      status: latest.status,
      events: arrivalEvents(data, latest),
    });
  }

  for (const enrollment of [...sport.enrollments].reverse()) {
    const view = schoolView(data, enrollment);
    // Oldest first within the stop, so it reads as a story.
    const arrived = sport.recruitments
      .filter((recruitment) => arrivedAt(recruitment, enrollment))
      .reverse();
    const left = sport.recruitments
      .filter((recruitment) => leftDuring(recruitment, enrollment))
      .reverse();
    stops.push({
      key: `${enrollment.startYear}-${view?.key ?? "school"}`,
      kind: "school",
      view,
      name: view?.name ?? "Undisclosed school",
      line: null,
      years: enrollmentYears(enrollment),
      events: [
        ...arrived.flatMap((recruitment) => arrivalEvents(data, recruitment)),
        ...left.flatMap((recruitment) => departureEvents(data, recruitment)),
      ],
    });
  }
  return stops;
}

/**
 * The high school stop at the bottom of the journey, if we know it. A high
 * school recruit's dropped commitments and decommits are listed here: that's
 * where they were when they happened.
 */
export function highSchoolStop(
  doc: PublishedPlayerDoc,
  data?: Schools,
  sport?: PlayerSport,
): JourneyStop | null {
  if (!doc.highSchoolName) return null;
  const events =
    data && sport
      ? sport.recruitments
          .filter(isHighSchool)
          .reverse()
          .flatMap((recruitment) => departureEvents(data, recruitment))
      : [];
  const town = [doc.hometownCity, doc.hometownState].filter(Boolean).join(", ");
  return {
    key: "high-school",
    kind: "high-school",
    view: null,
    name: doc.highSchoolName,
    line: [town, "high school"].filter(Boolean).join(" · "),
    years: doc.hsGradYear ? `Class of ${doc.hsGradYear}` : null,
    events,
  };
}

export type InterestStatus =
  | "committed"
  | "visited"
  | "visit_scheduled"
  | "coach_visit"
  | "offered"
  | "contacted";

/** Strongest first: what a school's row leads with. */
const INTEREST_RANK: InterestStatus[] = [
  "committed",
  "visited",
  "visit_scheduled",
  "coach_visit",
  "offered",
  "contacted",
];

export const INTEREST_LABELS: Record<InterestStatus, string> = {
  committed: "Committed",
  visited: "Visited",
  visit_scheduled: "Visit scheduled",
  coach_visit: "Coach visit",
  offered: "Offered",
  contacted: "Reported contact",
};

export interface InterestRow {
  key: string;
  view: WireSchoolView | null;
  status: InterestStatus;
  /** The status in words, with the visit type when reported: "Official visit". */
  label: string;
  /** When the leading fact happened: "Oct 12". */
  date: string;
  /** The rest of what's reported for the school: "Offered Oct 4 · Visited Oct 8". */
  detail: string | null;
  /** The coach most recently reported recruiting them for this school. */
  recruitedBy: string | null;
  cycleYear: number;
}

interface InterestFact {
  type: InterestStatus;
  occurredAt: string;
  place: Place;
  eventId: number;
  recruiterName?: string;
  visitType?: VisitType;
}

/** "Official visit", "Unofficial visit scheduled", or the plain label. */
function factLabel(fact: Pick<InterestFact, "type" | "visitType">) {
  if (!fact.visitType) return INTEREST_LABELS[fact.type];
  const kind = VISIT_TYPE_LABELS[fact.visitType];
  return fact.type === "visited" ? `${kind} visit` : `${kind} visit scheduled`;
}

/**
 * Schools with reported interest in the player: offers, contact, and visits,
 * one row per school per portal entry. A row leads with the strongest thing
 * reported (committed, then a visit, a scheduled visit, an offer, contact)
 * and lists the rest as detail. Newest entry first.
 */
export function profileInterest(
  data: PortalPlayerData,
  sport: PlayerSport,
): InterestRow[] {
  return sport.recruitments.flatMap((recruitment) => {
    const facts: InterestFact[] = [
      ...recruitment.offers.map((offer) => ({
        type: "offered" as const,
        occurredAt: offer.occurredAt,
        place: offer,
        eventId: offer.eventId,
        recruiterName: offer.recruiterName,
      })),
      ...(recruitment.interest ?? []).map((item) => ({
        type: item.type,
        occurredAt: item.occurredAt,
        place: item,
        eventId: item.eventId,
        recruiterName: item.recruiterName,
        visitType: item.visitType,
      })),
    ];
    const committedTo =
      recruitment.status !== "entered" && recruitment.status !== "withdrawn"
        ? recruitment.destination
        : undefined;
    const commitment = [...recruitment.events]
      .reverse()
      .find((event) => event.type === "committed" && !event.superseded);

    const schools = new Map<string, InterestFact[]>();
    for (const fact of facts) {
      const key =
        schoolView(data, fact.place)?.key ?? `undisclosed-${fact.eventId}`;
      schools.set(key, [...(schools.get(key) ?? []), fact]);
    }

    return [...schools.entries()]
      .map(([key, group]): InterestRow & { rank: number; at: number } => {
        const all = [...group];
        if (samePlace(committedTo, group[0]?.place) && commitment) {
          all.push({
            type: "committed",
            occurredAt: commitment.occurredAt,
            place: group[0]!.place,
            eventId: commitment.id,
          });
        }
        // Lead with the strongest fact; its latest occurrence if repeated.
        const lead = all
          .slice()
          .sort(
            (a, b) =>
              INTEREST_RANK.indexOf(a.type) - INTEREST_RANK.indexOf(b.type) ||
              Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
          )[0]!;
        const rest = all
          .filter((fact) => fact !== lead)
          .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
          .map(
            (fact) =>
              `${factLabel(fact)} ${formatWireDate(fact.occurredAt, true)}`,
          );
        const recruiter = group
          .filter((fact) => fact.recruiterName)
          .sort(
            (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
          )[0];
        return {
          key: `${recruitment.id}-${key}`,
          view: schoolView(data, lead.place),
          status: lead.type,
          label: factLabel(lead),
          date: formatWireDate(lead.occurredAt, true),
          detail: rest.length ? rest.join(" · ") : null,
          recruitedBy: recruiter?.recruiterName ?? null,
          cycleYear: recruitment.cycleYear,
          rank: INTEREST_RANK.indexOf(lead.type),
          at: Date.parse(lead.occurredAt),
        };
      })
      .sort((a, b) => a.rank - b.rank || b.at - a.at)
      .map(({ rank: _rank, at: _at, ...row }) => row);
  });
}

// ---------- Sidebar ----------

interface MiniPlayer {
  id: number;
  path: string;
  name: string;
  initials: string;
  /** "WR · S. Illinois → undecided". */
  line: string;
  status: PublishedRecruitment["status"] /** The pill's word when it isn't the tracker's: "Uncommitted" for a recruit. */;
  statusLabel?: string;
}

export interface SideList {
  title: string;
  description: string;
  players: MiniPlayer[];
  /** Said when nobody else matches yet. */
  empty: string;
  link: { label: string; href: string };
}

function miniPlayer(
  data: PortalWireData,
  row: PublishedWireRow,
  recruit = false,
): MiniPlayer {
  const to = schoolView(data, row.destination)?.name;
  // A recruit leaves a high school; a transfer, a college.
  const from = recruit
    ? (row.highSchoolName ?? "High school")
    : (schoolView(data, row.origin)?.name ?? "Undisclosed");
  const move =
    row.status === "withdrawn"
      ? recruit
        ? from
        : `returning to ${from}`
      : `${from} → ${to ?? (recruit ? "uncommitted" : "undecided")}`;
  return {
    id: row.playerId,
    path: playerPath({ id: row.playerId, slug: row.slug }),
    name: playerName(row),
    initials: `${row.firstName[0] ?? ""}${row.lastName[0] ?? ""}`.toUpperCase(),
    line: [row.position, move].filter(Boolean).join(" · "),
    status: row.status,
    ...(recruit && row.status === "entered"
      ? { statusLabel: "Uncommitted" }
      : {}),
  };
}

const SIDE_LIST_SIZE = 3;

/**
 * The sidebar: others leaving the same school this cycle, and others at the
 * same position. Built from the cycle's cached wire, so it costs no
 * extra query. A list with nobody in it yet still shows, with its tracker link.
 */
export function sideLists(
  wire: PortalWireData,
  doc: PublishedPlayerDoc,
  sport: PlayerSport,
  recruitment: PublishedRecruitment,
  currentCycle: number,
): SideList[] {
  const others = groupWirePlayers(wire.rows)
    .map((player) => player.latest)
    .filter(
      (row, index, rows) =>
        row.playerId !== doc.id &&
        rows.findIndex((other) => other.playerId === row.playerId) === index,
    );
  const recruit = isHighSchool(recruitment);
  const base = portalWirePath(
    sport.sportSlug,
    recruitment.cycleYear === currentCycle ? undefined : recruitment.cycleYear,
    recruitment.kind,
  );
  const link = (filters: Partial<WireFilters>) =>
    `${base}${filtersToSearch({ ...EMPTY_FILTERS, ...filters })}`;
  const sportLabel = portalSportLabel(sport.sportSlug);
  const lists: SideList[] = [];

  // A recruit's class is everyone's high school year: no "same school" list.
  const origin = recruit ? null : schoolView(wire, recruitment.origin);
  if (origin) {
    const players = others
      .filter((row) => samePlace(row.origin, recruitment.origin))
      .slice(0, SIDE_LIST_SIZE)
      .map((row) => miniPlayer(wire, row));
    lists.push({
      title: `${origin.name} portal moves`,
      description: `${recruitment.cycleYear} · ${sportLabel}`,
      players,
      empty: `No other ${origin.name} players in the ${recruitment.cycleYear} portal yet.`,
      link: {
        label: `${origin.name} in the tracker`,
        href: link({ school: origin.key }),
      },
    });
  }

  if (sport.position) {
    const players = others
      .filter((row) => row.position === sport.position)
      .slice(0, SIDE_LIST_SIZE)
      .map((row) => miniPlayer(wire, row, recruit));
    const group = positionPlural(sport.sportSlug, sport.position);
    lists.push(
      recruit
        ? {
            title: `More ${group} in the class`,
            description: `${sportLabel} · Class of ${recruitment.cycleYear}`,
            players,
            empty: `No other ${group} in the class of ${recruitment.cycleYear} yet.`,
            link: {
              label: "Full recruiting tracker",
              href: link({ position: sport.position }),
            },
          }
        : {
            title: `More ${group} in the portal`,
            description: `${sportLabel} · ${recruitment.cycleYear}`,
            players,
            empty: `No other ${group} in the ${recruitment.cycleYear} portal yet.`,
            link: {
              label: "Full portal tracker",
              href: link({ position: sport.position }),
            },
          },
    );
  }
  return lists;
}

/** "1 school", "5 schools". */
export function formatSchoolCount(count: number) {
  return `${count} school${count === 1 ? "" : "s"}`;
}

// ---------- Header facts and film ----------

export interface HeaderFact {
  label: string;
  value: string;
  /** The spelled-out value, when `value` is short ("LB" → "Linebacker"). */
  full?: string;
}

/**
 * The facts row under the player's name: number, position, size, class. A fact
 * we don't have is left out, never shown as a dash.
 */
export function headerFacts(
  sport: PlayerSport | undefined,
  latest: PublishedRecruitment | undefined,
): HeaderFact[] {
  if (!sport) return [];
  const facts: HeaderFact[] = [];
  if (sport.jerseyNumber !== undefined) {
    facts.push({ label: "Number", value: `#${sport.jerseyNumber}` });
  }
  if (sport.position) {
    facts.push({
      label: "Position",
      value: sport.position,
      full: positionLabel(sport.sportSlug, sport.position) ?? undefined,
    });
  }
  const size = formatSize(sport);
  if (size) facts.push({ label: "Ht / Wt", value: size });
  if (isHighSchool(latest)) {
    facts.push({
      label: "Class",
      value: String(latest!.cycleYear),
      full: `Class of ${latest!.cycleYear}`,
    });
    return facts;
  }
  const classCode = latest?.classAtEntry;
  if (classCode) {
    // The doc schema only admits `PLAYER_CLASS_CODES`, so both always resolve.
    facts.push({
      label: "Class",
      value: formatClass(classCode)!,
      full: playerClassLabel(classCode)!,
    });
  }
  return facts;
}

export interface FilmView {
  id: number;
  url: string;
  title: string;
  site: string;
  kind: string;
  /** "Nov 17, 2026", or null when the posting date isn't known. */
  date: string | null;
}

/** A film link as the page shows it. `postedOn` is a calendar date, so it's read at noon UTC: midnight would print the day before in New York. */
export function filmView(film: PublishedFilm): FilmView {
  return {
    id: film.id,
    url: film.url,
    title: film.title,
    site: FILM_SITE_LABELS[film.site],
    kind: FILM_KIND_LABELS[film.kind],
    date: film.postedOn ? formatWireDate(`${film.postedOn}T12:00:00Z`) : null,
  };
}

// ---------- Visits ----------

export type VisitKind = "official" | "unofficial" | "campus" | "coach";

export interface VisitRow {
  key: string;
  view: WireSchoolView | null;
  /** "Oct 12, 2026". */
  date: string;
  at: number;
  kind: VisitKind;
  /** "Official visit", "Coach visit", "Visit" when the type isn't reported. */
  label: string;
  /** Planned, not yet made. */
  scheduled: boolean;
  coach: string | null;
  cycleYear: number;
}

export interface VisitSummary {
  rows: VisitRow[];
  /** Made and planned campus visits, plus coach visits. */
  total: number;
  official: number;
  unofficial: number;
  coach: number;
  scheduled: number;
  /** Most visits first. */
  bySchool: {
    key: string;
    view: WireSchoolView | null;
    count: number;
    line: string;
  }[];
}

const VISIT_KIND_LABELS: Record<VisitKind, string> = {
  official: "Official visit",
  unofficial: "Unofficial visit",
  campus: "Visit",
  coach: "Coach visit",
};

/** Every campus and coach visit for the sport, newest first, with counts. */
export function playerVisits(
  data: PortalPlayerData,
  sport: PlayerSport,
): VisitSummary {
  const rows: VisitRow[] = sport.recruitments
    .flatMap((recruitment) =>
      (recruitment.interest ?? [])
        .filter((item) => item.type !== "contacted")
        .map((item): VisitRow => {
          const kind: VisitKind =
            item.type === "coach_visit"
              ? "coach"
              : (item.visitType ?? "campus");
          return {
            key: `${recruitment.id}-${item.eventId}`,
            view: schoolView(data, item),
            date: formatWireDate(item.occurredAt),
            at: Date.parse(item.occurredAt),
            kind,
            label: VISIT_KIND_LABELS[kind],
            scheduled: item.type === "visit_scheduled",
            coach: item.recruiterName ?? null,
            cycleYear: recruitment.cycleYear,
          };
        }),
    )
    .sort((a, b) => b.at - a.at);

  const schools = new Map<string, VisitRow[]>();
  for (const row of rows) {
    const key = row.view?.key ?? `undisclosed-${row.key}`;
    schools.set(key, [...(schools.get(key) ?? []), row]);
  }
  const bySchool = [...schools.entries()]
    .map(([key, group]) => {
      const counts = (["official", "unofficial", "campus", "coach"] as const)
        .map((kind) => {
          const n = group.filter((row) => row.kind === kind).length;
          if (!n) return null;
          const word = {
            official: "official",
            unofficial: "unofficial",
            campus: "visit",
            coach: "coach",
          }[kind];
          return kind === "campus"
            ? `${n} ${word}${n === 1 ? "" : "s"}`
            : `${n} ${word}`;
        })
        .filter(Boolean);
      return {
        key,
        view: group[0]!.view,
        count: group.length,
        line: counts.join(" · "),
        latest: group[0]!.at,
      };
    })
    .sort((a, b) => b.count - a.count || b.latest - a.latest)
    .map(({ latest: _latest, ...school }) => school);

  const count = (kind: VisitKind) =>
    rows.filter((row) => row.kind === kind).length;
  return {
    rows,
    total: rows.length,
    official: count("official"),
    unofficial: count("unofficial"),
    coach: count("coach"),
    scheduled: rows.filter((row) => row.scheduled).length,
    bySchool,
  };
}

/** `/players/<slug>-<id>/schools` and `/visits`. */
export function playerSubpagePath(
  doc: { id: number; slug: string },
  page: "schools" | "visits",
) {
  return `${playerPath(doc)}/${page}`;
}

// ---------- High school recruiting ----------

/**
 * The page with high school recruitments taken out, for while recruiting
 * isn't public. Null when that leaves nothing: a player who is only a high
 * school recruit isn't on the site yet.
 */
export function withoutHighSchool(
  data: PortalPlayerData,
): PortalPlayerData | null {
  const sports = data.doc.sports.map((sport) => ({
    ...sport,
    recruitments: sport.recruitments.filter(
      (recruitment) => recruitment.kind !== "high_school",
    ),
  }));
  const hidden = sports.some(
    (sport, index) =>
      sport.recruitments.length !== data.doc.sports[index]!.recruitments.length,
  );
  if (!hidden) return data;
  if (!sports.some((sport) => sport.recruitments.length > 0)) return null;
  return { ...data, doc: { ...data.doc, sports } };
}

/** Whether a recruitment is a high school recruit's, not a transfer. */
export const isHighSchool = (
  recruitment: Pick<PublishedRecruitment, "kind"> | undefined,
) => recruitment?.kind === "high_school";
