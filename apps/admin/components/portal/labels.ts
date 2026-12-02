import type { EventSourceType } from "@redshirt-sports/db/portal";

// Plain module (no "use client") so server pages can read these maps too.

export const EVENT_LABELS: Record<string, string> = {
  announced: "Announced they'll enter (staged)",
  entered: "Entered the portal",
  offered: "Offer",
  contacted: "Reported contact",
  visit_scheduled: "Visit scheduled",
  visited: "Visited",
  coach_visit: "Coach visit (a coach visited them)",
  committed: "Committed",
  decommitted: "Decommitted (back in the portal)",
  signed: "Signed",
  enrolled: "Enrolled",
  withdrew: "Withdrew from the portal",
};

export const STATUS_LABELS: Record<string, string> = {
  announced: "Staged",
  entered: "In portal",
  committed: "Committed",
  signed: "Signed",
  enrolled: "Enrolled",
  withdrawn: "Withdrew",
};

export const SOURCE_LABELS: Record<EventSourceType, string> = {
  social: "Social post",
  email: "Email",
  school: "School announcement",
  reporter: "Reporter",
  submission: "Submission",
  redshirt: "Our reporting",
};
