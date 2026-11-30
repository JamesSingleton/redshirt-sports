import { beforeEach, describe, expect, it } from "vitest";

import {
  getPollVoterBallotStatsForSeason,
  submitBallot,
} from "../src/queries/voting";
import { pollRankingsTable } from "../src/schema";
import {
  ballotEntries,
  createPollWeekFixture,
  createVoter,
  db,
  FIXTURE_YEAR,
  type PollWeekFixture,
  resetDatabase,
} from "./fixtures";

let fixture: PollWeekFixture;

beforeEach(async () => {
  await resetDatabase();
  fixture = await createPollWeekFixture({ weekCount: 2 });
});

describe("getPollVoterBallotStatsForSeason", () => {
  it("counts only weeks whose rankings are published", async () => {
    const voter = await createVoter(fixture);
    for (const weekId of fixture.weekIds) {
      await submitBallot({
        pollId: fixture.pollId,
        userId: voter.id,
        weekId: weekId!,
        entries: ballotEntries(fixture),
      });
    }
    // Week 1 is published; week 2 is still open for voting.
    await db.insert(pollRankingsTable).values({
      pollId: fixture.pollId,
      weekId: fixture.weekIds[0]!,
      schoolId: fixture.schoolIds[0]!,
      rank: 1,
      points: 25,
    });

    const stats = await getPollVoterBallotStatsForSeason({
      pollId: fixture.pollId,
      year: FIXTURE_YEAR,
    });

    expect(stats.get(voter.id)).toMatchObject({
      seasonBallotCount: 1,
      totalBallotCount: 1,
    });
  });
});
