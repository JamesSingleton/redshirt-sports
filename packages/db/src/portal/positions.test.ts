import { describe, expect, it } from "vitest";

import { isValidPosition, normalizePosition } from "./constants";

describe("football positions", () => {
  it("allows a whole unit: OL and DB", () => {
    expect(isValidPosition("football", "OL")).toBe(true);
    expect(isValidPosition("football", "DB")).toBe(true);
  });
});

describe("normalizePosition", () => {
  it("keeps a code we have", () => {
    expect(normalizePosition("football", "OL")).toBe("OL");
    expect(normalizePosition("football", "qb")).toBe("QB");
  });

  it("maps ESPN codes we name differently", () => {
    expect(normalizePosition("football", "G")).toBe("IOL");
    expect(normalizePosition("football", "C")).toBe("IOL");
    expect(normalizePosition("football", "DT")).toBe("DL");
    expect(normalizePosition("football", "PK")).toBe("K");
    expect(normalizePosition("football", "FB")).toBe("RB");
  });

  it("leaves a code it can't place blank", () => {
    expect(normalizePosition("football", "DE")).toBe("");
    expect(normalizePosition("football", "")).toBe("");
    // C is a basketball position; the football alias doesn't apply.
    expect(normalizePosition("mens-basketball", "C")).toBe("C");
    expect(normalizePosition("mens-basketball", "G")).toBe("");
  });
});
