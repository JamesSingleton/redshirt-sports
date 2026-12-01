import { keys as analytics } from "@redshirt-sports/analytics/keys";
import { keys as auth } from "@redshirt-sports/auth/keys";
import { keys as db } from "@redshirt-sports/db/keys";
import { keys as core } from "@redshirt-sports/next-config/keys";
import { keys as observability } from "@redshirt-sports/observability/keys";
import { keys as sanity } from "@redshirt-sports/sanity/keys";
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  skipValidation: process.env.SKIP_ENV_VALIDATION === "true",
  extends: [core(), observability(), analytics(), auth(), db(), sanity()],
  server: {
    CLERK_WEBHOOK_SECRET: z.string().startsWith("whsec_"),
    SANITY_REVALIDATE_SECRET: z.string().min(1),
    CACHE_REVALIDATE_SECRET: z.string().min(1),
    SCHOOL_SYNC_SECRET: z.string().min(1),
    /** Bearer token the sync-conference Sanity Function sends. Separate from the school sync's. */
    CONFERENCE_SYNC_SECRET: z.string().min(1),
    /**
     * "true" puts the transfer portal wire and player pages on the public site.
     * Anything else keeps them 404 while players are entered in admin.
     */
    PORTAL_PUBLIC: z.enum(["true", "false"]).optional(),
    /**
     * "true" also shows high school recruits: their player pages, and their
     * recruiting on mixed players' pages. Needs PORTAL_PUBLIC too.
     */
    RECRUITING_PUBLIC: z.enum(["true", "false"]).optional(),
    /** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. The ratings cron refuses to run without it. */
    CRON_SECRET: z.string().min(16).optional(),
    UPSTASH_REDIS_REST_URL: z.url(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  },
  client: {},
  runtimeEnv: {
    CLERK_WEBHOOK_SECRET: process.env.CLERK_WEBHOOK_SECRET,
    SANITY_REVALIDATE_SECRET: process.env.SANITY_REVALIDATE_SECRET,
    CACHE_REVALIDATE_SECRET: process.env.CACHE_REVALIDATE_SECRET,
    SCHOOL_SYNC_SECRET: process.env.SCHOOL_SYNC_SECRET,
    CONFERENCE_SYNC_SECRET: process.env.CONFERENCE_SYNC_SECRET,
    PORTAL_PUBLIC: process.env.PORTAL_PUBLIC,
    RECRUITING_PUBLIC: process.env.RECRUITING_PUBLIC,
    CRON_SECRET: process.env.CRON_SECRET,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  },
});
