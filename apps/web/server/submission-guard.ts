import { checkBotId } from "botid/server";
import { headers } from "next/headers";
import type { z } from "zod";

import { portalSubmissionRatelimit } from "@/server/ratelimit";

// The checks every public submission passes, in the order the actions run
// them: a honeypot (in the action), BotID, validation, then rate limits by IP
// and by email.

export const SENT_MESSAGE =
  "Thanks. An editor will review this before anything appears on the site.";

export const BOT_MESSAGE =
  "We couldn't verify this request. Please reload the page and try again.";

export const LIMIT_MESSAGE =
  "That's a lot of submissions. Please try again in an hour.";

export const SERVER_MESSAGE =
  "Something went wrong on our end. Please try again.";

/** One message per field, the first issue for each. */
export function fieldErrors<Field extends string>(
  ...errors: (z.ZodError | undefined)[]
) {
  const out: Partial<Record<Field, string>> = {};
  for (const issue of errors.flatMap((error) => error?.issues ?? [])) {
    const field = issue.path[0] as Field;
    out[field] ??= issue.message;
  }
  return out;
}

/** A form field as text, capped so a huge post can't flood validation. */
export function formText(formData: FormData, name: string, max = 1000) {
  const value = formData.get(name);
  return typeof value === "string" ? value.slice(0, max) : "";
}

export async function isBot() {
  return (await checkBotId()).isBot;
}

/** True when this key may submit again. Fails open: BotID still stands guard. */
function allowed(key: string) {
  return portalSubmissionRatelimit
    .limit(key)
    .then((result) => result.success)
    .catch((error: unknown) => {
      console.warn("Portal submission rate limiter unavailable:", error);
      return true;
    });
}

/** Under the hourly limit for both this IP and this email. */
export async function withinLimits(email: string) {
  const ip =
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const [ipOk, emailOk] = await Promise.all([
    allowed(`ip:${ip}`),
    allowed(`email:${email}`),
  ]);
  return ipOk && emailOk;
}
