import { describe, expect, it } from "vitest";

import { parseFilmUrl } from "./film";

describe("parseFilmUrl", () => {
  it.each([
    ["https://www.hudl.com/video/3/123/abc", "hudl"],
    ["https://youtu.be/dQw4w9WgXcQ", "youtube"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "youtube"],
    ["https://twitter.com/someone/status/1", "x"],
    ["https://x.com/someone/status/1", "x"],
    ["https://www.instagram.com/reel/abc/", "instagram"],
    ["https://www.maxpreps.com/video/abc", "maxpreps"],
    ["https://vimeo.com/123", "vimeo"],
  ])("accepts %s as %s", (url, site) => {
    expect(parseFilmUrl(`  ${url} `)).toEqual({ ok: true, url, site });
  });

  it.each([
    ["http://www.hudl.com/video/1", "https://"],
    ["https://hudl.com.evil.test/video/1", "Hudl"],
    ["https://nothudl.com/video/1", "Hudl"],
    ["https://www.youtube.com/", "video itself"],
    ["https://user:pw@youtube.com/watch", "https://"],
    ["youtube.com/watch?v=1", "full https://"],
    [`https://youtube.com/${"a".repeat(500)}`, "500"],
  ])("refuses %s", (url, message) => {
    const result = parseFilmUrl(url);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(message);
  });
});
