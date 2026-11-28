import type { SanityImageAsset } from "@redshirt-sports/sanity/types";

import type { Division } from "@/types";

export type WithClassName<T = object> = T & {
  className?: string;
};

export type Maybe<T> = T | null | undefined;

export type Conference = {
  _id: string;
  name: string;
  shortName?: string;
  slug: string;
  description: string;
  logo?: SanityImageAsset;
  division: Division;
};

export type BreadcrumbProps = {
  title: string;
  href: string;
}[];

export interface Ballot {
  id: string;
  userId: string;
  division: string;
  week: number;
  year: number;
  createdAt: Date;
  teamId: string;
  rank: number;
  points: number;
  sportId?: string;
  schoolId?: string;
}
