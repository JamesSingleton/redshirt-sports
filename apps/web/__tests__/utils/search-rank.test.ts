import { RECENCY_HALF_LIFE_DAYS, rankSearchResults } from "@/utils/search-rank";

function daysBefore(base: string, days: number) {
  return new Date(Date.parse(base) - days * 86_400_000).toISOString();
}

const NEWEST = "2026-12-01T00:00:00.000Z";

describe("rankSearchResults", () => {
  it("puts a fresh story ahead of an equally relevant old one", () => {
    const ranked = rankSearchResults([
      { id: "old", _score: 10, publishedAt: daysBefore(NEWEST, 400) },
      { id: "new", _score: 10, publishedAt: NEWEST },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["new", "old"]);
  });

  it("halves an older story's weight every half-life", () => {
    const ranked = rankSearchResults([
      { id: "new", _score: 10, publishedAt: NEWEST },
      {
        id: "strong-older",
        _score: 21,
        publishedAt: daysBefore(NEWEST, RECENCY_HALF_LIFE_DAYS),
      },
      {
        id: "weak-older",
        _score: 19,
        publishedAt: daysBefore(NEWEST, RECENCY_HALF_LIFE_DAYS),
      },
    ]);
    expect(ranked.map((r) => r.id)).toEqual([
      "strong-older",
      "new",
      "weak-older",
    ]);
  });

  it("lets a headline match from years ago beat a passing mention today", () => {
    const ranked = rankSearchResults([
      { id: "mention", _score: 1, publishedAt: NEWEST },
      { id: "headline", _score: 10, publishedAt: daysBefore(NEWEST, 1500) },
    ]);
    expect(ranked[0]?.id).toBe("headline");
  });

  it("breaks ties by date and keeps undated stories", () => {
    const ranked = rankSearchResults([
      { id: "undated", _score: 2, publishedAt: null },
      { id: "a", _score: 7, publishedAt: daysBefore(NEWEST, 1) },
      { id: "b", _score: 7, publishedAt: NEWEST },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["b", "a", "undated"]);
    expect(rankSearchResults([])).toEqual([]);
  });

  it("puts a dated story ahead of an undated one with the same rank", () => {
    const ranked = rankSearchResults([
      { id: "undated", _score: 7, publishedAt: null },
      { id: "dated", _score: 7, publishedAt: NEWEST },
      { id: "undated-2", _score: 7, publishedAt: null },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["dated", "undated", "undated-2"]);
  });
});
