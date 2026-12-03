/*
 * This file configures the initialization of Sentry on the client.
 * The config you add here will be used whenever a users loads a page in their browser.
 * https://docs.sentry.io/platforms/javascript/guides/nextjs/
 */

import * as Sentry from "@sentry/nextjs";

import { dataCollection } from "./data-collection";
import {
  clientBeforeSend,
  clientDenyUrls,
  clientIgnoreErrors,
} from "./filters";

export const initializeSentry = (): ReturnType<typeof Sentry.init> =>
  Sentry.init({
    // Read directly, not through `keys()`: that would put zod and env-nextjs in
    // every page's first-load JS. The app's env.ts validates it at build.
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

    dataCollection,

    // Adjust this value in production, or use tracesSampler for greater control
    tracesSampleRate: 1,

    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false,

    ignoreErrors: clientIgnoreErrors,
    denyUrls: clientDenyUrls,
    // Drop Twitter/X iOS in-app browser chrome CONFIG ReferenceErrors
    // (updateFooterPositions / updateGapFiller) — requires both the CONFIG
    // wording and those chrome stack function names.
    beforeSend: clientBeforeSend,

    // You can remove this option if you're not planning to use the Sentry Session Replay feature:
    integrations: [
      // Send console.log, console.error, and console.warn calls as logs to Sentry
      Sentry.consoleLoggingIntegration({ levels: ["log", "error", "warn"] }),
    ],
  });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
