import { describe, expect, it } from "vitest";

import { toPublicPath } from "./public-path";

describe("toPublicPath", () => {
  it("maps each document type to its site path", () => {
    expect(toPublicPath("post", "big-win")).toBe("/big-win");
    expect(toPublicPath("post", "/big-win")).toBe("/big-win");
    expect(toPublicPath("author", "jane-doe")).toBe("/people/jane-doe");
    expect(toPublicPath("school", "/montana")).toBe("/college/teams/montana");
  });

  it.each(["//evil.example", "/\\evil.example", "\\\\evil.example"])(
    "keeps %s on this site",
    (slug) => {
      expect(toPublicPath("post", slug)).toBe("/evil.example");
    },
  );
});
