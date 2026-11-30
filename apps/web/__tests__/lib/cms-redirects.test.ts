import { toCmsRedirects } from "@/lib/cms-redirects";

function row(source: string, destination: string, permanent?: boolean) {
  return {
    source: { current: source },
    destination: { current: destination },
    permanent,
  };
}

describe("toCmsRedirects", () => {
  it("keeps same-site paths and maps permanent", () => {
    expect(
      toCmsRedirects([
        row("/old-headline", "/new-headline", true),
        row("/retired", "/college/news?type=feature"),
      ]),
    ).toEqual([
      {
        source: "/old-headline",
        destination: "/new-headline",
        permanent: true,
      },
      {
        source: "/retired",
        destination: "/college/news?type=feature",
        permanent: false,
      },
    ]);
  });

  it.each([
    "//evil.example/phish",
    "/\\evil.example",
    "/ok\\..\\evil",
    "https://evil.example",
    "relative",
    "/with space",
  ])("drops a destination that could leave the site: %s", (destination) => {
    expect(toCmsRedirects([row("/old", destination)])).toEqual([]);
  });

  it.each(["//evil.example", "/:path*", "/news/(.*)", "/a+", "/{x}"])(
    "drops a source that is not a literal path: %s",
    (source) => {
      expect(toCmsRedirects([row(source, "/new")])).toEqual([]);
    },
  );
});
