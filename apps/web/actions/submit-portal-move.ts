"use server";

import {
  moveSubmissionSchema,
  submitterSchema,
} from "@redshirt-sports/db/portal";
import { createPlayerSubmission } from "@redshirt-sports/db/queries";
import * as Sentry from "@sentry/nextjs";

import { portalIsPublic } from "@/lib/portal-data";
import {
  SUBMIT_FIELDS,
  type SubmitField,
  type SubmitState,
} from "@/lib/portal-submit";
import {
  BOT_MESSAGE,
  fieldErrors,
  formText,
  isBot,
  LIMIT_MESSAGE,
  SENT_MESSAGE,
  SERVER_MESSAGE,
  withinLimits,
} from "@/server/submission-guard";

const SENT: SubmitState = { status: "sent", message: SENT_MESSAGE };

/**
 * The public "report a move" form. Nothing here touches players or the
 * tracker: a submission lands in an inbox for an editor to check and enter.
 *
 * In order: a honeypot (bots that fill every field get a fake thank-you),
 * BotID, validation, then rate limits by IP and by email.
 */
export async function submitPortalMove(
  _previous: SubmitState,
  formData: FormData,
): Promise<SubmitState> {
  if (!portalIsPublic()) {
    return { status: "error", message: "Submissions aren't open yet." };
  }

  const values = Object.fromEntries(
    SUBMIT_FIELDS.map((field) => [field, formText(formData, field)]),
  ) as Record<SubmitField, string>;

  // Hidden from people; only a script fills it in.
  if (formText(formData, "website")) return SENT;

  if (await isBot()) {
    return { status: "error", message: BOT_MESSAGE, values };
  }

  const submitter = submitterSchema.safeParse(values);
  const payload = moveSubmissionSchema.safeParse({ ...values, type: "move" });
  if (!submitter.success || !payload.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: fieldErrors<SubmitField>(submitter.error, payload.error),
      values,
    };
  }

  if (!(await withinLimits(submitter.data.submitterEmail))) {
    return { status: "error", message: LIMIT_MESSAGE, values };
  }

  try {
    await createPlayerSubmission({ ...submitter.data, payload: payload.data });
  } catch (error) {
    Sentry.captureException(error);
    return { status: "error", message: SERVER_MESSAGE, values };
  }
  return SENT;
}
