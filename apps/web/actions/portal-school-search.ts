"use server";

import {
  searchHighSchools,
  searchPortalSchools,
} from "@redshirt-sports/db/queries";
import { urlFor } from "@redshirt-sports/sanity/client";
import { headers } from "next/headers";

import { portalIsPublic } from "@/lib/portal-data";
import { portalSchoolSearchRatelimit } from "@/server/ratelimit";

// Read-only searches for the "report a move" form's school pickers. They
// return only what the picker shows; picking a school sends its id, and the
// submit action looks the name up again.

const MAX_QUERY = 60;

async function allowed() {
  if (!portalIsPublic()) return false;
  const ip =
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  return portalSchoolSearchRatelimit
    .limit(`ip:${ip}`)
    .then((result) => result.success)
    .catch(() => true);
}

/** A small square logo for a school's Sanity image, or null. */
function logoUrl(image: unknown) {
  const ref = (image as { asset?: { _ref?: unknown } } | null)?.asset?._ref;
  if (typeof ref !== "string") return null;
  try {
    return urlFor(image as Parameters<typeof urlFor>[0])
      .width(40)
      .height(40)
      .fit("max")
      .url();
  } catch {
    return null;
  }
}

export interface CollegeOption {
  id: string;
  name: string;
  shortName: string | null;
  logoUrl: string | null;
}

export async function searchColleges(query: unknown): Promise<CollegeOption[]> {
  if (typeof query !== "string" || !(await allowed())) return [];
  const schools = await searchPortalSchools(query.slice(0, MAX_QUERY), 8);
  return schools
    .filter((school) => school.name || school.shortName)
    .map((school) => ({
      id: school.id,
      name: (school.name ?? school.shortName)!,
      shortName: school.shortName,
      logoUrl: logoUrl(school.image),
    }));
}

export interface HighSchoolOption {
  id: number;
  name: string;
  city: string | null;
  state: string | null;
}

export async function searchHighSchoolList(
  query: unknown,
): Promise<HighSchoolOption[]> {
  if (typeof query !== "string" || !(await allowed())) return [];
  const schools = await searchHighSchools(query.slice(0, MAX_QUERY), 8);
  // No player counts: those are for editors.
  return schools.map(({ id, name, city, state }) => ({
    id,
    name,
    city,
    state,
  }));
}
