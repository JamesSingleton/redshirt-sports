import { trackerGet, trackerOptions } from "@/lib/tracker-api";

/** One sport's transfer portal tracker for one cycle, every move. */
export const GET = trackerGet("transfer");
export const OPTIONS = trackerOptions;
