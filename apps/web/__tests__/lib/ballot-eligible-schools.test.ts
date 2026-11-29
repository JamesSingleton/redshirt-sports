const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }));

vi.mock("@redshirt-sports/sanity/client", () => ({
  client: { fetch: mockFetch },
}));

import { getBallotEligibleSanityIds } from "@/lib/ballot-eligible-schools";

describe("getBallotEligibleSanityIds", () => {
  beforeEach(() => mockFetch.mockReset());

  it("returns the poll's school ids as a set", async () => {
    mockFetch.mockResolvedValue(["school-a", "school-b"]);
    const ids = await getBallotEligibleSanityIds("football", "fcs");
    expect([...ids]).toEqual(["school-a", "school-b"]);
    expect(mockFetch).toHaveBeenCalledWith(expect.any(String), {
      sport: "football",
      subgrouping: "fcs",
    });
  });

  it("treats a missing result as no eligible schools", async () => {
    mockFetch.mockResolvedValue(null);
    expect((await getBallotEligibleSanityIds("football", "fcs")).size).toBe(0);
  });
});
