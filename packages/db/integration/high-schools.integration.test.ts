import { eq, isNull } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createHighSchool,
  listHighSchools,
  mergeHighSchools,
  searchHighSchools,
  updateHighSchool,
} from "../src/queries/high-schools";
import {
  createPortalPlayer,
  updatePlayerBio,
} from "../src/queries/portal-admin";
import { pushPortal } from "../src/queries/portal-publish";
import {
  highSchoolsTable,
  playerAuditLogTable,
  playersTable,
} from "../src/schema";
import { db, resetDatabase } from "./fixtures";

beforeEach(resetDatabase);

async function player(id: number) {
  const [row] = await db
    .select({
      highSchoolId: playersTable.highSchoolId,
      highSchoolName: playersTable.highSchoolName,
      pendingSince: playersTable.pendingSince,
    })
    .from(playersTable)
    .where(eq(playersTable.id, id));
  return row!;
}

const schools = () =>
  db
    .select({ id: highSchoolsTable.id, name: highSchoolsTable.name })
    .from(highSchoolsTable)
    .orderBy(highSchoolsTable.id);

describe("high schools", () => {
  it("links a typed name to the school already on the list", async () => {
    const a = await createPortalPlayer({
      firstName: "A",
      lastName: "One",
      hometownState: "VA",
      highSchoolName: " Benedictine  College Prep ",
    });
    const b = await createPortalPlayer({
      firstName: "B",
      lastName: "Two",
      hometownState: "va",
      highSchoolName: "benedictine college prep",
    });
    const [only] = await schools();
    expect(await schools()).toHaveLength(1);
    expect(only).toMatchObject({ name: "Benedictine College Prep" });
    expect(await player(a.id)).toMatchObject({
      highSchoolId: only!.id,
      highSchoolName: "Benedictine College Prep",
    });
    expect(await player(b.id)).toMatchObject({
      highSchoolId: only!.id,
      highSchoolName: "Benedictine College Prep",
    });
  });

  it("prefers the school in the player's state when two share a name", async () => {
    await createHighSchool({ name: "Central", city: "Omaha", state: "NE" });
    const texas = await createHighSchool({ name: "Central", state: "TX" });
    const { id } = await createPortalPlayer({
      firstName: "A",
      lastName: "One",
      hometownState: "TX",
      highSchoolName: "Central",
    });
    expect((await player(id)).highSchoolId).toBe(texas.id);
  });

  it("links a picked school by id, copying its name, and clears it", async () => {
    const school = await createHighSchool({
      name: "Bishop Gorman",
      state: "NV",
    });
    const { id } = await createPortalPlayer({
      firstName: "A",
      lastName: "One",
    });
    await updatePlayerBio({
      playerId: id,
      firstName: "A",
      lastName: "One",
      highSchoolId: school.id,
      highSchoolName: "ignored when an id is given",
    });
    expect(await player(id)).toMatchObject({
      highSchoolId: school.id,
      highSchoolName: "Bishop Gorman",
    });
    await updatePlayerBio({ playerId: id, firstName: "A", lastName: "One" });
    expect(await player(id)).toMatchObject({
      highSchoolId: null,
      highSchoolName: null,
    });
    await expect(
      updatePlayerBio({
        playerId: id,
        firstName: "A",
        lastName: "One",
        highSchoolId: 99_999,
      }),
    ).rejects.toMatchObject({ code: "high_school_not_found" });
  });

  it("refuses a second school with the same name and place", async () => {
    await createHighSchool({
      name: "Mater Dei",
      city: "Santa Ana",
      state: "CA",
    });
    await expect(
      createHighSchool({ name: "mater dei", city: "santa ana", state: "ca" }),
    ).rejects.toMatchObject({ code: "high_school_exists" });
  });

  it("renames a school on every player and queues them for the push", async () => {
    const { id } = await createPortalPlayer({
      firstName: "A",
      lastName: "One",
      highSchoolName: "Benedictine",
    });
    await pushPortal({ trigger: "admin" });
    const [school] = await schools();
    const saved = await updateHighSchool({
      id: school!.id,
      name: "Benedictine College Prep",
      city: "Richmond",
      state: "va",
    });
    expect(saved).toMatchObject({ state: "VA", players: 1 });
    expect(await player(id)).toMatchObject({
      highSchoolName: "Benedictine College Prep",
      pendingSince: expect.any(Date),
    });
    expect(
      await db
        .select({ after: playerAuditLogTable.after })
        .from(playerAuditLogTable)
        .where(isNull(playerAuditLogTable.pushId)),
    ).toEqual([{ after: { highSchoolName: "Benedictine College Prep" } }]);

    // Moving it without a rename leaves players alone.
    await pushPortal({ trigger: "admin" });
    await updateHighSchool({
      id: school!.id,
      name: "Benedictine College Prep",
      city: "Goochland",
      state: "VA",
    });
    expect((await player(id)).pendingSince).toBeNull();
  });

  it("merges a duplicate into the school to keep", async () => {
    const keep = await createHighSchool({
      name: "Benedictine College Prep",
      state: "VA",
    });
    const dupe = await createHighSchool({
      name: "Benedictine Prep",
      state: "VA",
    });
    const { id } = await createPortalPlayer({
      firstName: "A",
      lastName: "One",
      highSchoolId: dupe.id,
    });
    expect((await listHighSchools()).map((s) => [s.name, s.players])).toEqual([
      ["Benedictine College Prep", 0],
      ["Benedictine Prep", 1],
    ]);
    expect(
      await mergeHighSchools({ fromId: dupe.id, intoId: keep.id }),
    ).toMatchObject({ moved: 1 });
    expect(await player(id)).toMatchObject({
      highSchoolId: keep.id,
      highSchoolName: "Benedictine College Prep",
    });
    expect((await schools()).map((s) => s.id)).toEqual([keep.id]);
    await expect(
      mergeHighSchools({ fromId: keep.id, intoId: keep.id }),
    ).rejects.toMatchObject({ code: "high_school_merge_same" });
    await expect(
      mergeHighSchools({ fromId: dupe.id, intoId: keep.id }),
    ).rejects.toMatchObject({ code: "high_school_not_found" });
  });

  it("searches by name or city once two characters are typed", async () => {
    await createHighSchool({
      name: "Mater Dei",
      city: "Santa Ana",
      state: "CA",
    });
    await createHighSchool({
      name: "St. John Bosco",
      city: "Bellflower",
      state: "CA",
    });
    expect((await searchHighSchools("m")).length).toBe(0);
    expect((await searchHighSchools("dei")).map((s) => s.name)).toEqual([
      "Mater Dei",
    ]);
    expect((await searchHighSchools("bell")).map((s) => s.name)).toEqual([
      "St. John Bosco",
    ]);
    expect(await searchHighSchools("%%")).toEqual([]);
  });
});
