import type { SanityImageAsset } from "@redshirt-sports/sanity/types";

import type { Conference } from "./common";

export interface Division {
  _id: string;
  _updatedAt: string;
  name: string;
  heading: string;
  longName: string;
  slug: string;
  description: string;
  logo: SanityImageAsset;
  conferences: Conference[];
}
