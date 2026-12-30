import { postLitescrape } from "@/server/lib/litescrape/client";
import {
  mapLitescrapeOrganicResults,
  parseLitescrapeGoogleSearch,
} from "@/server/lib/litescrape/serp-mapper";
import { LITESCRAPE_USD_PER_REQUEST } from "@/server/lib/litescrape/pricing";
import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import {
  SERP_ANALYSIS_DEPTH,
  type SerpLiveItem,
  type SerpQuery,
} from "@/server/lib/dataforseo/serp";
import { clampSerpDepth } from "@/server/lib/serp-results";
import { AppError } from "@/server/lib/errors";
import {
  getIsoCountryCode,
  isSupportedLocationCode,
} from "@/shared/keyword-locations";

/** LiteScrape returns at most 10 organic results per page and 3 pages per call. */
const LITESCRAPE_RESULTS_PER_PAGE = 10;
const LITESCRAPE_MAX_PAGES_PER_CALL = 3;

interface Chunk {
  start: number;
  pages: number;
}

/**
 * The requests one organic SERP read at this depth needs: the first call reads
 * up to three pages (30 results), each further ten results is one more call at
 * the next `start` offset.
 */
export function litescrapeSerpChunks(depth: number): Chunk[] {
  const clamped = clampSerpDepth(depth);
  const pages = Math.min(
    LITESCRAPE_MAX_PAGES_PER_CALL,
    Math.ceil(clamped / LITESCRAPE_RESULTS_PER_PAGE),
  );
  const chunks: Chunk[] = [{ start: 0, pages }];
  for (
    let start = pages * LITESCRAPE_RESULTS_PER_PAGE;
    start < clamped;
    start += LITESCRAPE_RESULTS_PER_PAGE
  ) {
    chunks.push({ start, pages: 1 });
  }
  return chunks;
}

/**
 * DataForSEO location names carry the country last ("Austin,Texas,United
 * States"); LiteScrape's `location` wants "Austin, Texas". Country-level names
 * have no sub-country part to send, so they are omitted (gl covers them).
 */
export function litescrapeLocationName(name: string): string | undefined {
  const parts = name
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 3) return undefined;
  return parts.slice(0, -1).join(", ");
}

function buildLitescrapeSerpPayload(input: SerpQuery, chunk: Chunk) {
  const location = input.locationName
    ? litescrapeLocationName(input.locationName)
    : undefined;
  return {
    q: input.keyword,
    num: LITESCRAPE_RESULTS_PER_PAGE,
    pages: chunk.pages,
    start: chunk.start,
    gl: getIsoCountryCode(input.locationCode),
    hl: input.languageCode,
    device: input.device ?? "desktop",
    ...(location ? { location } : {}),
  };
}

/**
 * Live organic Google SERP through LiteScrape, mapped to the DataForSEO
 * `google-organic-live-advanced` item shape so callers need no change.
 */
export async function fetchLitescrapeLiveSerp(
  input: SerpQuery,
): Promise<DataforseoApiResponse<SerpLiveItem[]>> {
  if (!isSupportedLocationCode(input.locationCode)) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Unsupported location code ${input.locationCode} for LiteScrape SERP lookup.`,
    );
  }
  const depth = clampSerpDepth(input.depth ?? SERP_ANALYSIS_DEPTH);
  const items: SerpLiveItem[] = [];
  let billedRequests = 0;

  for (const chunk of litescrapeSerpChunks(depth)) {
    const { json, billed } = await postLitescrape(
      "/api/google/search",
      buildLitescrapeSerpPayload(input, chunk),
    );
    if (billed) billedRequests++;
    const parsed = parseLitescrapeGoogleSearch(json);
    items.push(
      ...mapLitescrapeOrganicResults(parsed.organic_results),
    );
  }

  const byRank = items
    .filter((item) => (item.rank_absolute ?? 0) <= depth)
    .sort((a, b) => (a.rank_absolute ?? 0) - (b.rank_absolute ?? 0));

  return {
    data: byRank,
    billing: {
      path: ["serp", "google", "organic"],
      costUsd: billedRequests * LITESCRAPE_USD_PER_REQUEST,
    },
  };
}
