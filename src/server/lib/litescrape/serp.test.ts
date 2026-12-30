import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseLitescrapeGoogleSearch } from "./serp-mapper";
import {
  fetchLitescrapeLiveSerp,
  litescrapeLocationName,
  litescrapeSerpChunks,
} from "./serp";
import {
  LITESCRAPE_USD_PER_REQUEST,
  litescrapeSerpRequests,
  litescrapeSerpUsd,
} from "./pricing";

vi.mock("cloudflare:workers", () => ({ env: {} }));

const mocks = vi.hoisted(() => ({
  getOptionalEnvValue: vi.fn<(name: string) => Promise<string | undefined>>(),
}));

vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: mocks.getOptionalEnvValue,
}));

const US_LOCATION = 2840;

function okSerp(count: number, start: number, billed = true) {
  return new Response(
    JSON.stringify({
      organic_results: Array.from({ length: count }, (_, index) => ({
        position: index + 1,
        position_absolute: start + index + 1,
        title: `Result ${start + index + 1}`,
        link: `https://site${start + index + 1}.example/page`,
        displayed_link: `https://site${start + index + 1}.example › page`,
        snippet: `Snippet ${start + index + 1}`,
      })),
      billed,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function postBody(fetchMock: ReturnType<typeof vi.fn>, call = 0) {
  const init = fetchMock.mock.calls[call]?.[1] as RequestInit | undefined;
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
}

beforeEach(() => {
  mocks.getOptionalEnvValue.mockImplementation(async (name) =>
    name === "LITESCRAPE_API_KEY" ? "litescrape-test-key" : undefined,
  );
});

describe("LiteScrape pricing", () => {
  it("prices one request per 30 results, then one per further 10", () => {
    expect(litescrapeSerpRequests(10)).toBe(1);
    expect(litescrapeSerpRequests(30)).toBe(1);
    expect(litescrapeSerpRequests(40)).toBe(2);
    expect(litescrapeSerpRequests(100)).toBe(8);
    expect(litescrapeSerpUsd(10)).toBeCloseTo(LITESCRAPE_USD_PER_REQUEST);
  });

  it("agrees with the requests the fetcher actually makes at every depth", () => {
    for (let depth = 10; depth <= 100; depth += 10) {
      expect(litescrapeSerpChunks(depth)).toHaveLength(
        litescrapeSerpRequests(depth),
      );
    }
  });
});

describe("LiteScrape location names", () => {
  it("drops the trailing country DataForSEO appends", () => {
    expect(litescrapeLocationName("Austin,Texas,United States")).toBe(
      "Austin, Texas",
    );
    expect(litescrapeLocationName("United States")).toBeUndefined();
  });
});

describe("LiteScrape live SERP", () => {
  it("maps organic results to the DataForSEO snapshot item shape", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(okSerp(10, 0));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLitescrapeLiveSerp({
      keyword: "coffee beans",
      locationCode: US_LOCATION,
      languageCode: "en",
      depth: 10,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://api.litescrape.com/api/google/search",
    );
    expect(postBody(fetchMock)).toMatchObject({
      q: "coffee beans",
      num: 10,
      pages: 1,
      start: 0,
      gl: "us",
      hl: "en",
      device: "desktop",
    });
    const item = result.data[0];
    expect(item).toMatchObject({
      type: "organic",
      rank_group: 1,
      rank_absolute: 1,
      domain: "site1.example",
      title: "Result 1",
      url: "https://site1.example/page",
      description: "Snippet 1",
      breadcrumb: "https://site1.example › page",
    });
    expect(result.billing).toEqual({
      path: ["serp", "google", "organic"],
      costUsd: LITESCRAPE_USD_PER_REQUEST,
    });
  });

  it("reads three pages in the first call and steps start for deeper ranks", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(okSerp(30, 0))
      .mockResolvedValueOnce(okSerp(10, 30))
      .mockResolvedValueOnce(okSerp(10, 40));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLitescrapeLiveSerp({
      keyword: "coffee beans",
      locationCode: US_LOCATION,
      languageCode: "en",
      depth: 50,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(postBody(fetchMock, 0)).toMatchObject({ pages: 3, start: 0 });
    expect(postBody(fetchMock, 1)).toMatchObject({ pages: 1, start: 30 });
    expect(postBody(fetchMock, 2)).toMatchObject({ pages: 1, start: 40 });
    expect(result.data).toHaveLength(50);
    expect(result.data.at(-1)?.rank_absolute).toBe(50);
    expect(result.billing.costUsd).toBeCloseTo(3 * LITESCRAPE_USD_PER_REQUEST);
  });

  it("bills nothing for a request LiteScrape did not bill", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(okSerp(0, 0, false)),
    );

    const result = await fetchLitescrapeLiveSerp({
      keyword: "no results here",
      locationCode: US_LOCATION,
      languageCode: "en",
      depth: 10,
    });

    expect(result.data).toEqual([]);
    expect(result.billing.costUsd).toBe(0);
  });

  it("sends a city location in LiteScrape's format", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(okSerp(1, 0));
    vi.stubGlobal("fetch", fetchMock);

    await fetchLitescrapeLiveSerp({
      keyword: "coffee",
      locationCode: US_LOCATION,
      languageCode: "en",
      locationName: "Austin,Texas,United States",
      depth: 10,
    });

    expect(postBody(fetchMock)).toMatchObject({ location: "Austin, Texas" });
  });

  it("retries a 503 and classifies a 401 as upstream unavailable", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(okSerp(1, 0));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLitescrapeLiveSerp({
      keyword: "coffee",
      locationCode: US_LOCATION,
      languageCode: "en",
      depth: 10,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.data).toHaveLength(1);

    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: "Invalid API key" }), {
            status: 401,
          }),
        ),
    );
    await expect(
      fetchLitescrapeLiveSerp({
        keyword: "coffee",
        locationCode: US_LOCATION,
        languageCode: "en",
        depth: 10,
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
  });
});

describe("LiteScrape response parsing", () => {
  it("rejects a payload without organic_results", () => {
    expect(() => parseLitescrapeGoogleSearch({ nope: true })).toThrowError(
      /unexpected response/,
    );
  });
});
