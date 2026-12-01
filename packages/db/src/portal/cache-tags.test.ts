import { describe, expect, it } from "vitest";

import { playerTag, portalWireTag } from "./cache-tags";

describe("cache tags", () => {
  it("keeps the transfer portal's tags as they were", () => {
    expect(portalWireTag("football", 2027)).toBe("portal:football:2027");
    expect(portalWireTag("football", 2027, "transfer")).toBe(
      "portal:football:2027",
    );
  });

  it("gives high school recruiting its own tag, so neither expires the other", () => {
    expect(portalWireTag("football", 2027, "high_school")).toBe(
      "recruiting:football:2027",
    );
    expect(playerTag(100003)).toBe("player:100003");
  });
});
