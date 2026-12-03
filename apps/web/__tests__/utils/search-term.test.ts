import {
  MAX_SEARCH_LENGTH,
  normalizeSearchTerm,
  storyTypeForTerm,
  toTextQuery,
} from "@/utils/search-term";

describe("normalizeSearchTerm", () => {
  it("trims the term and treats missing or blank as empty", () => {
    expect(normalizeSearchTerm("  alabama ")).toBe("alabama");
    expect(normalizeSearchTerm("   ")).toBe("");
    expect(normalizeSearchTerm(undefined)).toBe("");
  });

  it("uses the first value of a repeated param", () => {
    expect(normalizeSearchTerm(["texas", "ohio"])).toBe("texas");
  });

  it("cuts long terms to the maximum length", () => {
    expect(normalizeSearchTerm("x".repeat(500))).toHaveLength(
      MAX_SEARCH_LENGTH,
    );
  });
});

describe("toTextQuery", () => {
  it("keeps whole words and makes the last one a prefix", () => {
    expect(toTextQuery("michigan wolverines")).toBe("michigan wolverines*");
    expect(toTextQuery("delaw")).toBe("delaw*");
  });

  it("drops query syntax someone might type or paste", () => {
    expect(toTextQuery('"VMI" -navy')).toBe("VMI navy*");
    expect(toTextQuery("Cincinnati-Nebraska")).toBe("Cincinnati-Nebraska*");
    expect(toTextQuery("fcs*")).toBe("fcs*");
  });

  it("is empty when nothing searchable is left", () => {
    expect(toTextQuery("")).toBe("");
    expect(toTextQuery(' - * " ')).toBe("");
  });
});

describe("storyTypeForTerm", () => {
  it("reads a lone format word as that format", () => {
    expect(storyTypeForTerm("Preview")).toBe("game-preview");
    expect(storyTypeForTerm(" previews ")).toBe("game-preview");
    expect(storyTypeForTerm("game  recaps")).toBe("game-recap");
  });

  it("leaves searches that only mention a format alone", () => {
    expect(storyTypeForTerm("VMI preview")).toBeUndefined();
    expect(storyTypeForTerm("alabama")).toBeUndefined();
  });
});
