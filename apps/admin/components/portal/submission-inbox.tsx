"use client";

import {
  FILM_KIND_LABELS,
  type FilmSubmission,
  type MoveSubmission,
  PLAYER_SUBMISSION_STATUSES,
  playerClassLabel,
  SUBMISSION_MOVE_LABELS,
  SUBMITTER_ROLE_LABELS,
} from "@redshirt-sports/db/portal";
import { Badge } from "@redshirt-sports/ui/components/badge";
import { Button } from "@redshirt-sports/ui/components/button";
import { toast } from "@redshirt-sports/ui/components/toast";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import {
  acceptFilmSubmissionAction,
  type PortalActionResult,
  reviewSubmission,
  type SubmissionInbox,
} from "@/actions/portal";

type Submission = SubmissionInbox["submissions"][number];

const SUBMISSION_STATUS_LABELS: Record<
  (typeof PLAYER_SUBMISSION_STATUSES)[number],
  string
> = {
  new: "New",
  accepted: "Accepted",
  rejected: "Rejected",
  spam: "Spam",
};

const sentOn = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Their link, unchecked: open it without passing our address along. */
function OutsideLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="underline underline-offset-4"
    >
      {href}
    </a>
  );
}

function Details({
  rows,
  links = [],
}: {
  rows: (readonly [string, string | undefined])[];
  links?: { label: string; href: string | undefined }[];
}) {
  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt className="text-muted-foreground shrink-0">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      {links.map(({ label, href }) =>
        href ? (
          <div key={label} className="flex gap-2 sm:col-span-2">
            <dt className="text-muted-foreground shrink-0">{label}</dt>
            <dd className="min-w-0 truncate">
              <OutsideLink href={href} />
            </dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

const feetAndInches = (inches: number | undefined) =>
  inches === undefined
    ? undefined
    : `${Math.floor(inches / 12)}′ ${inches % 12}″`;

const place = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(", ") || undefined;

/** A school they picked from our list, or one they typed in for us to check. */
const school = (name: string | undefined, id: unknown) =>
  name && !id ? `${name} (typed, not on our list)` : name;

function MoveDetails({ payload }: { payload: MoveSubmission }) {
  return (
    <Details
      rows={[
        ["What happened", SUBMISSION_MOVE_LABELS[payload.move]],
        ["Sport", payload.sportSlug],
        ["Date", payload.happenedOn],
        ["Suffix", payload.playerSuffix],
        ["Position", payload.position],
        [
          "Class",
          payload.classYear
            ? (playerClassLabel(payload.classYear) ?? payload.classYear)
            : undefined,
        ],
        [
          "Eligibility left",
          payload.eligibilityYears === undefined
            ? undefined
            : String(payload.eligibilityYears),
        ],
        ["Grad transfer", payload.isGradTransfer ? "Yes" : undefined],
        ["Height", feetAndInches(payload.heightIn)],
        [
          "Weight",
          payload.weightLb === undefined ? undefined : `${payload.weightLb} lb`,
        ],
        [
          "Jersey",
          payload.jerseyNumber === undefined
            ? undefined
            : `#${payload.jerseyNumber}`,
        ],
        [
          "Current school",
          school(payload.currentSchool, payload.currentSchoolId),
        ],
        [
          "New school",
          school(payload.destinationSchool, payload.destinationSchoolId),
        ],
        ["High school", school(payload.highSchool, payload.highSchoolId)],
        ["Hometown", place(payload.hometownCity, payload.hometownState)],
        [
          "HS class",
          payload.hsGradYear === undefined
            ? undefined
            : String(payload.hsGradYear),
        ],
        ["Note", payload.note],
      ]}
      links={[
        { label: "Link", href: payload.link },
        { label: "ESPN", href: payload.espnUrl },
        { label: "Film", href: payload.filmUrl },
      ]}
    />
  );
}

function FilmDetails({ payload }: { payload: FilmSubmission }) {
  return (
    <Details
      rows={[
        ["Title", payload.title],
        ["Kind", FILM_KIND_LABELS[payload.kind]],
        ["Sport", payload.sportSlug],
        ["Posted", payload.postedOn],
        ["Note", payload.note],
      ]}
      links={[{ label: "Film", href: payload.url }]}
    />
  );
}

const submissionTitle = (payload: Submission["payload"]) => {
  if (!payload) return "Unreadable submission";
  return payload.type === "film"
    ? `Film of ${payload.playerName}`
    : `${payload.playerFirstName} ${payload.playerLastName}`;
};

function SubmissionCard({ submission }: { submission: Submission }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { payload } = submission;
  const run = (action: () => Promise<PortalActionResult>, done: string) =>
    start(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(done || result.message);
      router.refresh();
    });
  const close = (status: "accepted" | "rejected" | "spam") =>
    run(
      () => reviewSubmission({ id: submission.id, status }),
      `Marked ${SUBMISSION_STATUS_LABELS[status].toLowerCase()}`,
    );
  const role =
    SUBMITTER_ROLE_LABELS[
      submission.submitterRole as keyof typeof SUBMITTER_ROLE_LABELS
    ] ?? submission.submitterRole;

  return (
    <li className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-medium">{submissionTitle(payload)}</h2>
          <p className="text-muted-foreground text-xs">
            #{submission.id} · {sentOn.format(new Date(submission.createdAt))}
          </p>
        </div>
        {submission.status === "new" ? null : (
          <Badge variant="outline">
            {SUBMISSION_STATUS_LABELS[submission.status]}
            {submission.reviewer ? ` by ${submission.reviewer}` : ""}
          </Badge>
        )}
      </div>

      {payload?.type === "move" ? <MoveDetails payload={payload} /> : null}
      {payload?.type === "film" ? <FilmDetails payload={payload} /> : null}

      <p className="text-muted-foreground text-xs">
        From {submission.submitterName ?? "someone"} ({role}) ·{" "}
        <a
          href={`mailto:${submission.submitterEmail}`}
          className="underline underline-offset-4"
        >
          {submission.submitterEmail}
        </a>
        {submission.matchedPlayerId ? (
          <>
            {" · "}
            <Link
              href={`/portal/players/${submission.matchedPlayerId}`}
              className="underline underline-offset-4"
            >
              Player #{submission.matchedPlayerId}
            </Link>
          </>
        ) : null}
      </p>

      {submission.status === "new" ? (
        <div className="flex flex-wrap gap-2">
          {payload?.type === "film" ? (
            <>
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  run(() => acceptFilmSubmissionAction(submission.id), "")
                }
              >
                Add to player
              </Button>
              <Button
                size="sm"
                variant="outline"
                render={<Link href={`/portal/players/${payload.playerId}`} />}
              >
                Open player
              </Button>
            </>
          ) : (
            <>
              {payload ? (
                <Button
                  size="sm"
                  render={
                    <Link href={`/portal/new?submission=${submission.id}`} />
                  }
                >
                  Add as a new player
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => close("accepted")}
              >
                Done (recorded on an existing player)
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => close("rejected")}
          >
            Reject
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => close("spam")}
          >
            Spam
          </Button>
        </div>
      ) : null}
    </li>
  );
}

/** Moves and film the public sent. Nothing here is on the site until an editor adds it. */
export function SubmissionInboxList({ inbox }: { inbox: SubmissionInbox }) {
  const last = inbox.submissions.at(-1);
  return (
    <div className="flex flex-col gap-4">
      <nav className="flex gap-3 text-sm" aria-label="Status">
        {PLAYER_SUBMISSION_STATUSES.map((status) => (
          <Link
            key={status}
            href={
              status === "new"
                ? "/portal/submissions"
                : `/portal/submissions?status=${status}`
            }
            aria-current={status === inbox.status ? "page" : undefined}
            className={
              status === inbox.status
                ? "font-medium"
                : "text-muted-foreground hover:underline"
            }
          >
            {SUBMISSION_STATUS_LABELS[status]}
          </Link>
        ))}
      </nav>
      {inbox.submissions.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border p-8 text-center text-sm">
          {inbox.status === "new"
            ? "Nothing waiting. New submissions show up here."
            : "None."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {inbox.submissions.map((submission) => (
            <SubmissionCard key={submission.id} submission={submission} />
          ))}
        </ul>
      )}
      {inbox.hasMore && last ? (
        <Link
          href={`/portal/submissions?status=${inbox.status}&before=${last.id}`}
          className="text-sm font-medium hover:underline"
        >
          Older submissions
        </Link>
      ) : null}
    </div>
  );
}
