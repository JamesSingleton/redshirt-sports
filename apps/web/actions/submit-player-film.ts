"use server";

import {
  filmSubmissionSchema,
  submitterSchema,
} from "@redshirt-sports/db/portal";
import { createPlayerSubmission } from "@redshirt-sports/db/queries";
import * as Sentry from "@sentry/nextjs";

import {
  isHighSchool,
  playerFullName,
  sportsByActivity,
  withoutHighSchool,
} from "@/components/portal/player-format";
import {
  getCachedPortalPlayer,
  portalIsPublic,
  recruitingIsPublic,
} from "@/lib/portal-data";
import {
  FILM_SUBMIT_FIELDS,
  type FilmSubmitField,
  type FilmSubmitState,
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

const SENT: FilmSubmitState = { status: "sent", message: SENT_MESSAGE };

/**
 * "Suggest film" on a player's page. Like "report a move", it only fills the
 * inbox: an editor watches the film and adds it with one click. The player
 * and sport come from the published profile, never from the form, so the
 * hidden `playerId` is the only thing the page itself sends.
 */
export async function submitPlayerFilm(
  _previous: FilmSubmitState,
  formData: FormData,
): Promise<FilmSubmitState> {
  if (!portalIsPublic()) {
    return { status: "error", message: "Submissions aren't open yet." };
  }

  const values = Object.fromEntries(
    FILM_SUBMIT_FIELDS.map((field) => [field, formText(formData, field)]),
  ) as Record<FilmSubmitField, string>;

  // Hidden from people; only a script fills it in.
  if (formText(formData, "website")) return SENT;

  if (await isBot()) {
    return { status: "error", message: BOT_MESSAGE, values };
  }

  const playerId = Number(formText(formData, "playerId", 20));
  const page = Number.isSafeInteger(playerId)
    ? await getCachedPortalPlayer(playerId)
    : null;
  const shown =
    page?.kind !== "player"
      ? null
      : recruitingIsPublic()
        ? page.data
        : withoutHighSchool(page.data);
  const doc = shown?.doc ?? null;
  const sport = doc ? sportsByActivity(doc)[0] : undefined;
  if (!doc || !sport) {
    return {
      status: "error",
      message: "We couldn't find that player. Reload the page and try again.",
      values,
    };
  }

  const submitter = submitterSchema.safeParse(values);
  const payload = filmSubmissionSchema.safeParse({
    ...values,
    type: "film",
    playerId: doc.id,
    playerName: playerFullName(doc),
    sportSlug: sport.sportSlug,
  });
  if (!submitter.success || !payload.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: fieldErrors<FilmSubmitField>(submitter.error, payload.error),
      values,
    };
  }

  // Most high school recruits are minors: their film comes through a parent
  // or a coach, not from the player or a stranger.
  const recruitOnly = sport.recruitments.every(isHighSchool);
  if (
    recruitOnly &&
    submitter.data.submitterRole !== "parent" &&
    submitter.data.submitterRole !== "coach"
  ) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: {
        submitterRole:
          "For a high school player, film has to come from a parent or guardian, or a coach.",
      },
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
