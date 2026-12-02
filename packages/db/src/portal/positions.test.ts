import { describe, expect, it } from "vitest";

import {
  guessOriginStartYear,
  isValidPosition,
  normalizePosition,
} from "./constants";

describe("positions", () => {
  it("allows every football code ESPN uses", () => {
    for (const code of [
      "QB",
      "RB",
      "FB",
      "WR",
      "TE",
      "OL",
      "OT",
      "G",
      "C",
      "DL",
      "DE",
      "DT",
      "NT",
      "LB",
      "OLB",
      "ILB",
      "MLB",
      "DB",
      "CB",
      "S",
      "ATH",
      "K",
      "P",
      "LS",
    ]) {
      expect(isValidPosition("football", code), code).toBe(true);
    }
  });

  it("allows ESPN's basketball G, F and C", () => {
    for (const code of ["G", "F", "C"]) {
      expect(isValidPosition("mens-basketball", code), code).toBe(true);
      expect(isValidPosition("womens-basketball", code), code).toBe(true);
    }
  });
});

describe("normalizePosition", () => {
  it("keeps a code we have", () => {
    expect(normalizePosition("football", "OL")).toBe("OL");
    expect(normalizePosition("football", "de")).toBe("DE");
  });

  it("maps another spelling of a position we have", () => {
    expect(normalizePosition("football", "PK")).toBe("K");
    expect(normalizePosition("football", "OG")).toBe("G");
    expect(normalizePosition("football", "SAF")).toBe("S");
  });

  it("leaves a code it can't place blank", () => {
    expect(normalizePosition("football", "XYZ")).toBe("");
    expect(normalizePosition("football", "")).toBe("");
    expect(normalizePosition("mens-basketball", "QB")).toBe("");
  });
});

describe("guessOriginStartYear", () => {
  it("counts back the seasons their class has played", () => {
    expect(guessOriginStartYear(2027, "FR")).toBe(2026);
    expect(guessOriginStartYear(2027, "RS-FR")).toBe(2025);
    expect(guessOriginStartYear(2027, "JR")).toBe(2024);
    expect(guessOriginStartYear(2027, "GR")).toBe(2022);
  });

  it("falls back to the season before the cycle", () => {
    expect(guessOriginStartYear(2027, null)).toBe(2026);
    expect(guessOriginStartYear(2027, "")).toBe(2026);
  });
});
