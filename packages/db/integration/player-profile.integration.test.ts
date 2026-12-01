import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { MAX_FILM_PER_SPORT } from "../src/portal/constants";
import { filmSubmissionSchema } from "../src/portal/submission";
import { mergePlayers } from "../src/queries/player-duplicates";
import {
  addPlayerFilm,
  listPlayerFilm,
  removePlayerFilm,
} from "../src/queries/player-film";
import {
  acceptFilmSubmission,
  createPlayerSubmission,
  getPlayerSubmission,
} from "../src/queries/player-submissions";
import { PortalWriteError } from "../src/queries/players";
import {
  createPortalPlayer,
  getPortalPlayer,
  updatePlayerSport,
} from "../src/queries/portal-admin";
import { getPublishedPlayer } from "../src/queries/portal-player";
import { pushPortal } from "../src/queries/portal-publish";
import { recordRecruitmentEvent } from "../src/queries/recruitments";
import {
  playerAuditLogTable,
  playerFilmTable,
  playerSubmissionsTable,
  playersTable,
  schoolsTable,
  sportsTable,
} from "../src/schema";
import { db, resetDatabase } from "./fixtures";

const day = (n: number) => new Date(Date.UTC(2027, 0, n));

let footballId: string;
let montana: string;
let boiseState: string;

async function newPlayer(firstName = "Jalen") {
  const { id } = await createPortalPlayer({
    firstName,
    lastName: "Brooks",
    entry: {
      sportId: footballId,
      cycleYear: 2027,
      origin: { schoolId: montana },
      enteredAt: day(2),
      classAtEntry: "RS-SO",
      attributes: { position: "QB" },
    },
  });
  const player = (await getPortalPlayer(id))!;
  return {
    id,
    sport: player.sports[0]!,
    recruitment: player.sports[0]!.recruitments[0]!,
  };
}

const film = (n: number) => ({
  url: `https://www.hudl.com/video/3/${n}/clip`,
  title: `Highlights ${n}`,
  kind: "highlights" as const,
});

beforeEach(async () => {
  await resetDatabase();
  footballId = randomUUID();
  await db
    .insert(sportsTable)
    .values({ id: footballId, slug: "football", name: "Football" });
  const schools = await db
    .insert(schoolsTable)
    .values([
      { name: "Montana", sanityId: "sanity-montana" },
      { name: "Boise State", sanityId: "sanity-boise-state" },
    ])
    .returning({ id: schoolsTable.id });
  montana = schools[0]!.id;
  boiseState = schools[1]!.id;
});

describe("player film", () => {
  it("adds and removes film, auditing each and marking the player pending", async () => {
    const { id, sport } = await newPlayer();
    await pushPortal({ trigger: "admin" });

    const added = await addPlayerFilm({
      playerId: id,
      playerSportId: sport.id,
      ...film(1),
      url: "  https://youtu.be/abc  ",
      postedOn: "2026-11-17",
    });
    expect(added).toMatchObject({
      url: "https://youtu.be/abc",
      site: "youtube",
      postedOn: "2026-11-17",
    });
    const [pending] = await db
      .select({ pendingSince: playersTable.pendingSince })
      .from(playersTable)
      .where(eq(playersTable.id, id));
    expect(pending?.pendingSince).not.toBeNull();

    await removePlayerFilm({ playerId: id, id: added.id });
    expect(await listPlayerFilm([sport.id])).toEqual([]);
    const audit = await db
      .select({
        entity: playerAuditLogTable.entity,
        action: playerAuditLogTable.action,
      })
      .from(playerAuditLogTable)
      .where(eq(playerAuditLogTable.entity, "player_film"));
    expect(audit.map((row) => row.action)).toEqual(["add", "remove"]);

    await expect(
      removePlayerFilm({ playerId: id, id: added.id }),
    ).rejects.toMatchObject({ code: "film_not_found" });
  });

  it("refuses other sites, duplicates, another player's sport, and more than the cap", async () => {
    const { id, sport } = await newPlayer();
    const other = await newPlayer("Ann");

    await expect(
      addPlayerFilm({
        playerId: id,
        playerSportId: sport.id,
        ...film(1),
        url: "https://example.org/v/1",
      }),
    ).rejects.toBeInstanceOf(PortalWriteError);
    await expect(
      addPlayerFilm({
        playerId: id,
        playerSportId: other.sport.id,
        ...film(1),
      }),
    ).rejects.toMatchObject({ code: "invalid_film" });

    await addPlayerFilm({ playerId: id, playerSportId: sport.id, ...film(1) });
    await expect(
      addPlayerFilm({ playerId: id, playerSportId: sport.id, ...film(1) }),
    ).rejects.toMatchObject({ code: "film_exists" });

    for (let n = 2; n <= MAX_FILM_PER_SPORT; n++) {
      await addPlayerFilm({
        playerId: id,
        playerSportId: sport.id,
        ...film(n),
      });
    }
    await expect(
      addPlayerFilm({ playerId: id, playerSportId: sport.id, ...film(99) }),
    ).rejects.toMatchObject({ code: "invalid_film" });

    // Another player's film can't be removed through this one.
    const [mine] = await listPlayerFilm([sport.id]);
    await expect(
      removePlayerFilm({ playerId: other.id, id: mine!.id }),
    ).rejects.toMatchObject({ code: "film_not_found" });
  });

  it("enforces https, the site list, and the number range in the database", async () => {
    const { sport } = await newPlayer();
    await expect(
      db.insert(playerFilmTable).values({
        playerSportId: sport.id,
        url: "http://www.hudl.com/video/1",
        site: "hudl",
        title: "x",
        kind: "game",
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(playerFilmTable).values({
        playerSportId: sport.id,
        url: "https://www.hudl.com/video/1",
        site: "tiktok",
        title: "x",
        kind: "game",
      }),
    ).rejects.toThrow();
    const { id } = await newPlayer("Ann");
    await expect(
      updatePlayerSport({
        playerId: id,
        sportId: footballId,
        attributes: { jerseyNumber: 100 },
      }),
    ).rejects.toThrow();
  });

  it("publishes the number and film, newest first, undated last", async () => {
    const { id, sport } = await newPlayer();
    await updatePlayerSport({
      playerId: id,
      sportId: footballId,
      attributes: { jerseyNumber: 7 },
    });
    await addPlayerFilm({ playerId: id, playerSportId: sport.id, ...film(1) });
    await addPlayerFilm({
      playerId: id,
      playerSportId: sport.id,
      ...film(2),
      postedOn: "2026-10-01",
    });
    await addPlayerFilm({
      playerId: id,
      playerSportId: sport.id,
      ...film(3),
      postedOn: "2026-11-17",
    });
    await pushPortal({ trigger: "admin" });

    const published = await getPublishedPlayer(id);
    expect(published?.kind).toBe("player");
    const doc = published?.kind === "player" ? published.data.doc : null;
    const football = doc!.sports[0]!;
    expect(football.jerseyNumber).toBe(7);
    expect(football.film!.map((link) => link.title)).toEqual([
      "Highlights 3",
      "Highlights 2",
      "Highlights 1",
    ]);
    expect(football.film![2]).not.toHaveProperty("postedOn");
    expect(football.film![0]).toMatchObject({
      site: "hudl",
      kind: "highlights",
    });
  });

  it("clears the number when the player enrolls somewhere new", async () => {
    const { id, recruitment } = await newPlayer();
    await updatePlayerSport({
      playerId: id,
      sportId: footballId,
      attributes: { jerseyNumber: 12 },
    });
    await recordRecruitmentEvent({
      recruitmentId: recruitment.id,
      type: "committed",
      occurredAt: day(4),
      school: { schoolId: boiseState },
    });
    // Committing isn't arriving: the number stays.
    expect((await getPortalPlayer(id))!.sports[0]!.jerseyNumber).toBe(12);
    await recordRecruitmentEvent({
      recruitmentId: recruitment.id,
      type: "enrolled",
      occurredAt: day(6),
      school: { schoolId: boiseState },
    });
    expect((await getPortalPlayer(id))!.sports[0]!.jerseyNumber).toBeNull();
    const audit = await db
      .select({ before: playerAuditLogTable.before })
      .from(playerAuditLogTable)
      .where(eq(playerAuditLogTable.entity, "player_sports"));
    expect(audit.map((row) => row.before)).toContainEqual({ jerseyNumber: 12 });
  });

  it("moves the merged player's film and number onto the survivor", async () => {
    const survivor = await newPlayer();
    const loser = await newPlayer("Jay");
    await addPlayerFilm({
      playerId: survivor.id,
      playerSportId: survivor.sport.id,
      ...film(1),
    });
    await addPlayerFilm({
      playerId: loser.id,
      playerSportId: loser.sport.id,
      ...film(1),
    });
    await addPlayerFilm({
      playerId: loser.id,
      playerSportId: loser.sport.id,
      ...film(2),
    });
    await updatePlayerSport({
      playerId: loser.id,
      sportId: footballId,
      attributes: { jerseyNumber: 4 },
    });

    await mergePlayers({ survivorId: survivor.id, loserId: loser.id });

    const after = (await getPortalPlayer(survivor.id))!.sports[0]!;
    expect(after.jerseyNumber).toBe(4);
    // The shared link isn't doubled; the new one moves over.
    expect(after.film.map((link) => link.title).sort()).toEqual([
      "Highlights 1",
      "Highlights 2",
    ]);
  });
});

describe("recruiter names", () => {
  it("records and publishes who recruited them on an offer or visit", async () => {
    const { id, recruitment } = await newPlayer();
    await recordRecruitmentEvent({
      recruitmentId: recruitment.id,
      type: "offered",
      occurredAt: day(3),
      school: { schoolId: boiseState },
      recruiterName: "  Pat Lane ",
    });
    await recordRecruitmentEvent({
      recruitmentId: recruitment.id,
      type: "visited",
      occurredAt: day(4),
      school: { schoolName: "Idaho" },
    });
    const events = (await getPortalPlayer(id))!.sports[0]!.recruitments[0]!
      .events;
    expect(events.map((event) => event.recruiterName)).toEqual([
      null,
      "Pat Lane",
      null,
    ]);

    await pushPortal({ trigger: "admin" });
    const published = await getPublishedPlayer(id);
    const doc = published?.kind === "player" ? published.data.doc : null;
    const published_ = doc!.sports[0]!.recruitments[0]!;
    expect(published_.offers[0]).toMatchObject({ recruiterName: "Pat Lane" });
    // Not reported: the key is absent, not null.
    expect(published_.interest![0]).not.toHaveProperty("recruiterName");
  });

  it("refuses a recruiter on anything but an offer, contact, or visit", async () => {
    const { recruitment } = await newPlayer();
    await expect(
      recordRecruitmentEvent({
        recruitmentId: recruitment.id,
        type: "committed",
        occurredAt: day(4),
        school: { schoolId: boiseState },
        recruiterName: "Pat Lane",
      }),
    ).rejects.toMatchObject({ code: "invalid_recruiter" });
    // The database holds the same line.
    await expect(
      db.execute(
        sql`update recruitment_events set recruiter_name = 'Pat Lane' where type = 'entered'`,
      ),
    ).rejects.toThrow();
  });
});

describe("visits", () => {
  it("records official and coach visits as interest and publishes their type", async () => {
    const { id, recruitment } = await newPlayer();
    await recordRecruitmentEvent({
      recruitmentId: recruitment.id,
      type: "visited",
      occurredAt: day(3),
      school: { schoolId: boiseState },
      visitType: "official",
    });
    const { recruitment: after } = await recordRecruitmentEvent({
      recruitmentId: recruitment.id,
      type: "coach_visit",
      occurredAt: day(4),
      school: { schoolName: "Idaho" },
      recruiterName: "Sam Ortiz",
    });
    // Interest never moves the status.
    expect(after.status).toBe("entered");

    await pushPortal({ trigger: "admin" });
    const published = await getPublishedPlayer(id);
    const doc = published?.kind === "player" ? published.data.doc : null;
    expect(doc!.sports[0]!.recruitments[0]!.interest).toEqual([
      expect.objectContaining({ type: "visited", visitType: "official" }),
      expect.objectContaining({
        type: "coach_visit",
        recruiterName: "Sam Ortiz",
      }),
    ]);
  });

  it("needs the coach on a coach visit, and a type only on a campus visit", async () => {
    const { recruitment } = await newPlayer();
    await expect(
      recordRecruitmentEvent({
        recruitmentId: recruitment.id,
        type: "coach_visit",
        occurredAt: day(4),
        school: { schoolId: boiseState },
      }),
    ).rejects.toMatchObject({ code: "invalid_recruiter" });
    await expect(
      recordRecruitmentEvent({
        recruitmentId: recruitment.id,
        type: "offered",
        occurredAt: day(4),
        school: { schoolId: boiseState },
        visitType: "official",
      }),
    ).rejects.toMatchObject({ code: "invalid_transition" });
    // The database holds both lines too.
    await expect(
      db.execute(
        sql`update recruitment_events set visit_type = 'official' where type = 'entered'`,
      ),
    ).rejects.toThrow();
    await expect(
      db.execute(
        sql`update recruitment_events set type = 'coach_visit', school_name = 'Idaho' where type = 'entered'`,
      ),
    ).rejects.toThrow();
  });
});

describe("film submissions", () => {
  const suggest = (
    playerId: number,
    url = "https://www.hudl.com/video/3/9/fan",
  ) =>
    createPlayerSubmission({
      submitterRole: "parent",
      submitterName: "Test Parent",
      submitterEmail: "parent@example.test",
      payload: filmSubmissionSchema.parse({
        type: "film",
        playerId,
        playerName: "Jalen Brooks",
        sportSlug: "football",
        url,
        title: "Junior highlights",
        kind: "highlights",
      }),
    });

  it("adds the film to the player and accepts the submission together", async () => {
    const { id, sport } = await newPlayer();
    await pushPortal({ trigger: "admin" });
    const { id: submissionId } = await suggest(id);

    expect(await acceptFilmSubmission({ id: submissionId })).toEqual({
      playerId: id,
      added: true,
    });
    expect(await listPlayerFilm([sport.id])).toEqual([
      expect.objectContaining({
        url: "https://www.hudl.com/video/3/9/fan",
        site: "hudl",
        title: "Junior highlights",
      }),
    ]);
    expect(await getPlayerSubmission(submissionId)).toMatchObject({
      status: "accepted",
      matchedPlayerId: id,
      reviewedAt: expect.any(Date),
      payload: { type: "film", playerId: id },
    });
    const [player] = await db
      .select({ pendingSince: playersTable.pendingSince })
      .from(playersTable)
      .where(eq(playersTable.id, id));
    expect(player?.pendingSince).not.toBeNull();

    // Once only.
    await expect(
      acceptFilmSubmission({ id: submissionId }),
    ).rejects.toMatchObject({ code: "invalid_film" });
  });

  it("accepts a link the player already has without adding it twice", async () => {
    const { id, sport } = await newPlayer();
    await addPlayerFilm({
      playerId: id,
      playerSportId: sport.id,
      url: "https://www.hudl.com/video/3/9/fan",
      title: "Already here",
      kind: "game",
    });
    const { id: submissionId } = await suggest(id);
    expect(await acceptFilmSubmission({ id: submissionId })).toEqual({
      playerId: id,
      added: false,
    });
    expect(await listPlayerFilm([sport.id])).toHaveLength(1);
    expect((await getPlayerSubmission(submissionId))?.status).toBe("accepted");
  });

  it("refuses a reported move, and leaves nothing half done", async () => {
    const { id: playerId } = await newPlayer();
    const [row] = await db
      .insert(playerSubmissionsTable)
      .values({
        submitterRole: "coach",
        submitterEmail: "coach@example.test",
        // A version 1 row: no type, so it reads as a move.
        payload: {
          v: 1,
          playerFirstName: "Test",
          playerLastName: "Player",
          sportSlug: "football",
          currentSchool: "Montana",
          move: "entered",
        },
      })
      .returning({ id: playerSubmissionsTable.id });
    expect((await getPlayerSubmission(row!.id))?.payload).toMatchObject({
      type: "move",
      v: 1,
    });
    await expect(acceptFilmSubmission({ id: row!.id })).rejects.toMatchObject({
      code: "invalid_film",
    });

    // A sport the player no longer has rolls back without accepting.
    const { id: filmId } = await createPlayerSubmission({
      submitterRole: "parent",
      submitterEmail: "parent@example.test",
      submitterName: "Test Parent",
      payload: filmSubmissionSchema.parse({
        type: "film",
        playerId,
        playerName: "Jalen Brooks",
        sportSlug: "baseball",
        url: "https://youtu.be/abc",
        title: "Swing",
        kind: "highlights",
      }),
    });
    await expect(acceptFilmSubmission({ id: filmId })).rejects.toMatchObject({
      code: "invalid_film",
    });
    expect((await getPlayerSubmission(filmId))?.status).toBe("new");
  });
});
