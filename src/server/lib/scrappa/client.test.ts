import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ env: {} }));

const mocks = vi.hoisted(() => ({
  getOptionalEnvValue: vi.fn<(name: string) => Promise<string | undefined>>(),
}));

vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: mocks.getOptionalEnvValue,
}));

const keywordBulk = (billable: boolean, keywords: unknown[] = []) => ({
  success: true,
  data: { location: 2840, language: "en", keywords },
  meta: { endpoint_family: "keyword_bulk", billable },
});

const coffee = {
  keyword: "coffee beans",
  volume: 201000,
  cpc: 1.58,
  competition: 0.87,
  seo_difficulty: 48,
};

beforeEach(() => {
  mocks.getOptionalEnvValue.mockImplementation(async (name) =>
    name === "SCRAPPA_API_KEY" ? "scrappa-test-key" : undefined,
  );
});

describe("Scrappa keyword bulk", () => {
  it("batches 10 keywords per call and bills only billable calls", async () => {
    const { fetchScrappaAdsSearchVolume, SCRAPPA_KEYWORDS_PER_CALL } =
      await import("./keywords");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(keywordBulk(true, [coffee])), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(keywordBulk(false, [])), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const keywords = Array.from({ length: 12 }, (_, i) => `kw ${i + 1}`);
    const result = await fetchScrappaAdsSearchVolume({
      keywords,
      locationCode: 2840,
      languageCode: "en",
    });

    expect(SCRAPPA_KEYWORDS_PER_CALL).toBe(10);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(firstUrl.origin + firstUrl.pathname).toBe(
      "https://scrappa.co/api/ubersuggest/keyword/bulk",
    );
    expect(firstUrl.searchParams.get("keywords")).toBe(
      keywords.slice(0, 10).join(","),
    );
    expect(firstUrl.searchParams.get("location")).toBe("2840");
    expect(firstUrl.searchParams.get("language")).toBe("en");
    expect(
      new URL(String(fetchMock.mock.calls[1]?.[0])).searchParams.get(
        "keywords",
      ),
    ).toBe("kw 11,kw 12");
    expect(result.data).toHaveLength(1);
    expect(result.billing.costUsd).toBeCloseTo(0.0003);
  });

  it("maps a 401 to upstream unavailable and retries a 503", async () => {
    const { fetchScrappaKeywordOverview } = await import("./keywords");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: "Invalid API key",
            code: "UNAUTHORIZED",
            status: 401,
          }),
          {
            status: 401,
          },
        ),
      ),
    );
    await expect(
      fetchScrappaKeywordOverview({
        keywords: ["coffee beans"],
        locationCode: 2840,
        languageCode: "en",
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(keywordBulk(true, [coffee])), {
          status: 200,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchScrappaKeywordOverview({
      keywords: ["coffee beans"],
      locationCode: 2840,
      languageCode: "en",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.data[0]?.keyword_properties?.keyword_difficulty).toBe(48);
  });
});
