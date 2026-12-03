"use server";

import {
  moveSubmissionSchema,
  submitterSchema,
} from "@redshirt-sports/db/portal";
import {
  createPlayerSubmission,
  lookupSubmissionSchools,
} from "@redshirt-sports/db/queries";
import * as Sentry from "@sentry/nextjs";

import { portalIsPublic } from "@/lib/portal-data";
import type { SubmitField, SubmitState } from "@/lib/portal-submit";
import {
  BOT_MESSAGE,
  fieldErrors,
  isBot,
  LIMIT_MESSAGE,
  SENT_MESSAGE,
  SERVER_MESSAGE,
  withinLimits,
} from "@/server/submission-guard";

const SENT: SubmitState = { status: "sent", message: SENT_MESSAGE };

const FIX: SubmitState["message"] = "Please fix the highlighted fields.";

/**
 * The public "report a move" form. Nothing here touches players, schools or
 * the tracker: a submission lands in an inbox for an editor to check and
 * enter.
 *
 * In order: a honeypot (bots that fill every field get a fake thank-you),
 * BotID, validation, rate limits by IP and by email, then the picked schools
 * are checked against our lists.
 */
export async function submitPortalMove(input: unknown): Promise<SubmitState> {
  if (!portalIsPublic()) {
    return { status: "error", message: "Submissions aren't open yet." };
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { status: "error", message: FIX };
  }
  const values = input as Record<string, unknown>;

  // Hidden from people; only a script fills it in.
  if (typeof values.website === "string" && values.website.trim()) return SENT;

  if (await isBot()) return { status: "error", message: BOT_MESSAGE };

  const submitter = submitterSchema.safeParse(values);
  // Always the current version: an older one would skip today's checks.
  const payload = moveSubmissionSchema.safeParse({
    ...values,
    v: 3,
    type: "move",
  });
  if (!submitter.success || !payload.success) {
    return {
      status: "error",
      message: FIX,
      errors: fieldErrors<SubmitField>(submitter.error, payload.error),
    };
  }

  if (!(await withinLimits(submitter.data.submitterEmail))) {
    return { status: "error", message: LIMIT_MESSAGE };
  }

  try {
    const data = { ...payload.data };
    // A picked school is only an id: take its name from our list. An id we
    // don't have is refused, never added.
    const found = await lookupSubmissionSchools({
      schoolIds: [data.currentSchoolId, data.destinationSchoolId].filter(
        (id): id is string => Boolean(id),
      ),
      highSchoolId: data.highSchoolId,
    });
    const errors: Partial<Record<SubmitField, string>> = {};
    if (data.currentSchoolId) {
      const name = found.schools.get(data.currentSchoolId);
      if (name) data.currentSchool = name;
      else errors.currentSchool = "Pick the school again.";
    }
    if (data.destinationSchoolId) {
      const name = found.schools.get(data.destinationSchoolId);
      if (name) data.destinationSchool = name;
      else errors.destinationSchool = "Pick the school again.";
    }
    if (data.highSchoolId) {
      if (found.highSchool) data.highSchool = found.highSchool.name;
      else errors.highSchool = "Pick the high school again.";
    }
    if (Object.keys(errors).length > 0) {
      return { status: "error", message: FIX, errors };
    }
    await createPlayerSubmission({ ...submitter.data, payload: data });
  } catch (error) {
    Sentry.captureException(error);
    return { status: "error", message: SERVER_MESSAGE };
  }
  return SENT;
}
