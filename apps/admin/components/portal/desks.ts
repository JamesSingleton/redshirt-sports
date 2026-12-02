import type { EntryKind } from "@/components/portal/entry-fields";

/**
 * The two player desks. They share players, the player page and Push to
 * site; each lists its own players and adds its own kind of entry.
 */
export const DESKS = {
  transfer: {
    base: "/portal",
    eyebrow: "Transfer portal",
    title: "Players",
    blurb:
      "Add players and record their moves. Saves stay private until you push; sources are never published.",
    add: "Add player",
    empty: "No players yet.",
  },
  high_school: {
    base: "/recruiting",
    eyebrow: "High school recruiting",
    title: "Recruits",
    blurb:
      "Add high school recruits and record their offers, visits and commitments. Saves stay private until you push; sources are never published.",
    add: "Add recruit",
    empty: "No recruits yet.",
  },
} as const satisfies Record<EntryKind, unknown>;

export type Desk = (typeof DESKS)[EntryKind];
