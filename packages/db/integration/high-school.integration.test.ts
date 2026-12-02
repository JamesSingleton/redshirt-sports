import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createPortalPlayer,
  getPortalPlayer,
  listPortalPlayers,
} from "../src/queries/portal-admin";
import { getPublishedPlayer } from "../src/queries/portal-player";
import { pushPortal } from "../src/queries/portal-publish";
import {
  openRecruitment,
  recordRecruitmentEvent,
  voidRecruitmentEvent,
} from "../src/queries/recruitments";
import {
  playerEnrollmentsTable,
  playersTable,
  publishedWireEventsTable,
  schoolsTable,
  sportsTable,
} from "../src/schema";
import { db, resetDatabase } from "./fixtures";

const day = (n: number) => new Date(Date.UTC(2026, 9, n));

let footballId: string;
let boiseState: string;
let montana: string;

const recruit = (overrides: Record<string, unknown> = {}) =>
  createPortalPlayer({
    firstName: "Kai",
    lastName: "Morgan",
    highSchoolName: "Sentinel",
    entry: {
      kind: "high_school",
      sportId: footballId,
      cycleYear: 2027,
      enteredAt: day(1),
      attributes: { position: "LB" },
      ...overrides,
    } as never,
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
      { name: "Boise State", sanityId: "sanity-boise-state" },
      { name: "Montana", sanityId: "sanity-montana" },
    ])
    .returning({ id: schoolsTable.id });
  boiseState = schools[0]!.id;
  montana = schools[1]!.id;
});

describe("high school recruitments", () => {
  it("opens with a class and no origin school, and sets the class on the player", async () => {
    const { id } = await recruit();
    const player = (await getPortalPlayer(id))!;
    expect(player.hsGradYear).toBe(2027);
    const [football] = player.sports;
    // No college yet: no enrollment is made up.
    expect(football!.enrollments).toEqual([]);
    expect(football!.recruitments).toEqual([
      expect.objectContaining({
        kind: "high_school",
        cycleYear: 2027,
        status: "entered",
        originName: null,
        classAtEntry: null,
        events: [expect.objectContaining({ type: "entered" })],
      }),
    ]);
  });

  it("refuses a player already in college, a different class on file, or a second open recruitment", async () => {
    const transfer = await createPortalPlayer({
      firstName: "Jalen",
      lastName: "Brooks",
      entry: {
        sportId: footballId,
        cycleYear: 2027,
        origin: { schoolId: montana },
        enteredAt: day(1),
      },
    });
    const opened = (await getPortalPlayer(transfer.id))!.sports[0]!
      .recruitments[0]!;
    await recordRecruitmentEvent({
      recruitmentId: opened.id,
      type: "withdrew",
      occurredAt: day(2),
    });
    await expect(
      openRecruitment({
        kind: "high_school",
        playerId: transfer.id,
        sportId: footballId,
        cycleYear: 2027,
        enteredAt: day(3),
      }),
    ).rejects.toMatchObject({ code: "already_in_college" });

    const { id } = await recruit();
    await expect(
      openRecruitment({
        kind: "high_school",
        playerId: id,
        sportId: footballId,
        cycleYear: 2027,
        enteredAt: day(3),
      }),
    ).rejects.toMatchObject({
      code: "recruitment_open",
      message: expect.stringContaining("open recruitment"),
    });

    // Class of 2028 on file, recruited as 2027: fix the bio first.
    const reclassified = await createPortalPlayer({
      firstName: "Ty",
      lastName: "Reed",
      hsGradYear: 2028,
    } as never);
    await expect(
      openRecruitment({
        kind: "high_school",
        playerId: reclassified.id,
        sportId: footballId,
        cycleYear: 2027,
        enteredAt: day(3),
      }),
    ).rejects.toMatchObject({ code: "class_mismatch" });
  });

  it("commits, signs, and enrolls into the player's first college", async () => {
    const { id } = await recruit();
    const opened = (await getPortalPlayer(id))!.sports[0]!.recruitments[0]!;
    for (const [type, n] of [
      ["offered", 2],
      ["committed", 3],
      ["signed", 4],
      ["enrolled", 5],
    ] as const) {
      await recordRecruitmentEvent({
        recruitmentId: opened.id,
        type,
        occurredAt: day(n),
        school: { schoolId: boiseState },
      });
    }
    const enrollments = await db
      .select({
        schoolId: playerEnrollmentsTable.schoolId,
        startYear: playerEnrollmentsTable.startYear,
        endYear: playerEnrollmentsTable.endYear,
      })
      .from(playerEnrollmentsTable);
    expect(enrollments).toEqual([
      { schoolId: boiseState, startYear: 2027, endYear: null },
    ]);

    // Undoing the enrollment takes the college away again, and nothing else.
    const enrolled = (await getPortalPlayer(
      id,
    ))!.sports[0]!.recruitments[0]!.events.at(-1)!;
    await voidRecruitmentEvent({ eventId: enrolled.id, reason: "typo" });
    expect(await db.select().from(playerEnrollmentsTable)).toEqual([]);
  });

  it("publishes with an empty origin, on its own tracker and cache tag", async () => {
    const { id } = await recruit();
    const opened = (await getPortalPlayer(id))!.sports[0]!.recruitments[0]!;
    await recordRecruitmentEvent({
      recruitmentId: opened.id,
      type: "committed",
      occurredAt: day(3),
      school: { schoolId: boiseState },
    });
    const pushed = await pushPortal({ trigger: "admin" });
    expect(pushed!.tags).toContain("recruiting:football:2027");
    expect(pushed!.tags).not.toContain("portal:football:2027");

    const wire = await db
      .select({ kind: publishedWireEventsTable.kind })
      .from(publishedWireEventsTable);
    expect(wire.map((row) => row.kind)).toEqual(["high_school", "high_school"]);

    const published = await getPublishedPlayer(id);
    const doc = published?.kind === "player" ? published.data.doc : null;
    expect(doc!.hsGradYear).toBe(2027);
    expect(doc!.sports[0]!.recruitments[0]).toMatchObject({
      kind: "high_school",
      origin: {},
      destination: { schoolId: boiseState },
    });
    const [player] = await db
      .select({ pendingSince: playersTable.pendingSince })
      .from(playersTable)
      .where(eq(playersTable.id, id));
    expect(player?.pendingSince).toBeNull();
  });

  it("lists recruits on their own desk, and transfers plus new players on the portal's", async () => {
    const kai = await recruit();
    const jalen = await createPortalPlayer({
      firstName: "Jalen",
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
    const bare = await createPortalPlayer({
      firstName: "Ty",
      lastName: "Reed",
    });
    const ids = async (kind: "transfer" | "high_school") =>
      (await listPortalPlayers({ kind })).map((player) => player.id).sort();

    expect(await ids("high_school")).toEqual([kai.id]);
    expect(await ids("transfer")).toEqual([jalen.id, bare.id].sort());
    expect(await listPortalPlayers()).toHaveLength(3);
  });
});
