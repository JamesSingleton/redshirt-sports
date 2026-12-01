import { render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import { wireData, wireRow } from "../../helpers/portal-wire";

const { mockRecruiting, mockCycles, mockWire, mockGetPageMetadata } =
  vi.hoisted(() => ({
    mockRecruiting: vi.fn(),
    mockCycles: vi.fn(),
    mockWire: vi.fn(),
    mockGetPageMetadata: vi.fn((input: unknown) => input),
  }));

vi.mock("@/lib/portal-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/portal-data")>()),
  recruitingIsPublic: mockRecruiting,
  getCachedPortalCycles: mockCycles,
  getCachedPortalWire: mockWire,
}));
vi.mock("@/lib/global-seo-settings", () => ({
  getPageMetadata: mockGetPageMetadata,
}));
vi.mock("@/components/portal/wire-view", () => ({
  WireView: (props: {
    initialCounts: unknown;
    totalPlayers: number;
    jsonUrl: string;
    initial: { rows: unknown[] };
  }) => (
    <div
      data-testid="wire-view"
      data-total={props.totalPlayers}
      data-counts={JSON.stringify(props.initialCounts)}
      data-json={props.jsonUrl}
      data-initial={props.initial.rows.length}
    />
  ),
}));
vi.mock("@/components/json-ld", () => ({
  JsonLdScript: ({ data, id }: { data: unknown; id: string }) => (
    <script type="application/ld+json" id={id}>
      {JSON.stringify(data)}
    </script>
  ),
}));
vi.mock("@/components/portal/wire-scope", () => ({
  WireScope: (props: {
    year: number;
    years: number[];
    currentYear: number;
    sports: Array<{ slug: string; label: string }>;
  }) => (
    <div
      data-testid="wire-scope"
      data-year={props.year}
      data-years={props.years.join(",")}
      data-current={props.currentYear}
      data-sports={props.sports.map((sport) => sport.label).join("|")}
    />
  ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  permanentRedirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    ...rest
  }: {
    children: ReactNode;
    href: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import ClassPage, {
  generateMetadata as classMetadata,
} from "@/app/college/[sport]/recruiting/[year]/page";
import RecruitingLayout from "@/app/college/[sport]/recruiting/layout";
import Loading from "@/app/college/[sport]/recruiting/loading";
import RecruitingPage, {
  generateMetadata,
} from "@/app/college/[sport]/recruiting/page";

/** The async content a page wraps in Suspense, rendered to an element. */
async function content(page: ReactElement) {
  const suspense = page as ReactElement<{ children: ReactElement }>;
  const child = suspense.props.children as ReactElement<object>;
  const Component = child.type as (props: object) => Promise<ReactElement>;
  const inner = await Component(child.props);
  const Wire = inner.type as (props: object) => Promise<ReactElement>;
  return Wire(inner.props as object);
}

const rows = [
  wireRow({
    eventId: 2,
    recruitmentId: 1,
    type: "committed",
    status: "committed",
  }),
  wireRow({ eventId: 1, recruitmentId: 1, status: "committed" }),
  wireRow({
    eventId: 3,
    recruitmentId: 2,
    type: "withdrew",
    status: "withdrawn",
  }),
];

describe("recruiting pages", () => {
  beforeEach(() => {
    mockRecruiting.mockReturnValue(true);
    mockCycles.mockResolvedValue({ cycles: [2027, 2026], current: 2027 });
    mockWire.mockResolvedValue(wireData(rows));
  });
  afterEach(() => vi.clearAllMocks());

  // Both pages' params: the class page reads `year`, the bare page ignores it.
  const sport = (extra: { sport?: string; year?: string } = {}) => ({
    params: Promise.resolve({ sport: "football", year: "", ...extra }),
  });

  it("is a real 404 until recruiting is public", async () => {
    mockRecruiting.mockReturnValue(false);
    expect(() => RecruitingPage(sport())).toThrow("NEXT_NOT_FOUND");
    expect(() => ClassPage(sport({ year: "2026" }))).toThrow("NEXT_NOT_FOUND");
    expect(await generateMetadata(sport())).toEqual({});
    expect(await classMetadata(sport({ year: "2026" }))).toEqual({});
  });

  it("shows the newest class from the recruiting tracker's own data", async () => {
    render(await content(RecruitingPage(sport())));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Class of 2027 FootballRecruiting",
    );
    expect(
      screen.getByRole("navigation", { name: "Breadcrumb" }),
    ).toHaveTextContent("Recruiting");
    expect(mockCycles).toHaveBeenCalledWith("football", "high_school");
    expect(mockWire).toHaveBeenCalledWith("football", 2027, "high_school");
    expect(screen.getByTestId("wire-view")).toHaveAttribute(
      "data-json",
      "/api/v1/college/football/recruiting/2027",
    );
    const ld = JSON.parse(
      document.querySelector('script[type="application/ld+json"]')!
        .textContent!,
    );
    expect(document.querySelector("script")!.id).toBe(
      "recruiting-football-2027",
    );
    expect(JSON.stringify(ld)).toContain("/college/football/recruiting");
  });

  it("shows a past class, and sends the newest to the bare URL", async () => {
    render(await content(ClassPage(sport({ year: "2026" }))));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Class of 2026 FootballRecruiting",
    );
    expect(mockWire).toHaveBeenCalledWith("football", 2026, "high_school");
    const newest = ClassPage(sport({ year: "2027" })) as ReactElement<{
      children: ReactElement;
    }>;
    const child = newest.props.children as ReactElement<object>;
    await expect(
      (child.type as (props: object) => Promise<ReactElement>)(child.props),
    ).rejects.toThrow("REDIRECT /college/football/recruiting");
    const bad = ClassPage(sport({ year: "20x6" })) as ReactElement<{
      children: ReactElement;
    }>;
    const badChild = bad.props.children as ReactElement<object>;
    await expect(
      (badChild.type as (props: object) => Promise<ReactElement>)(
        badChild.props,
      ),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("titles each page as a class, and keeps empty ones out of search", async () => {
    expect(await generateMetadata(sport())).toMatchObject({
      title: "College Football Recruiting: Class of 2027",
      description: expect.stringContaining("class of 2027"),
      slug: "/college/football/recruiting",
      noIndex: false,
    });
    mockWire.mockResolvedValue(null);
    expect(await classMetadata(sport({ year: "2026" }))).toMatchObject({
      title: "College Football Recruiting: Class of 2026",
      slug: "/college/football/recruiting/2026",
      noIndex: true,
    });
    expect(await generateMetadata(sport({ sport: "lacrosse" }))).toEqual({});
    expect(await classMetadata(sport({ year: "nope" }))).toEqual({});
  });

  it("wraps the page and shows a busy skeleton while loading", () => {
    render(<RecruitingLayout>child</RecruitingLayout>);
    expect(screen.getByText("child")).toBeInTheDocument();
    const { container } = render(<Loading />);
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
  });
});
