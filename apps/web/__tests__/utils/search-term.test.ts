import { MAX_SEARCH_LENGTH, normalizeSearchTerm } from "@/utils/search-term";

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
