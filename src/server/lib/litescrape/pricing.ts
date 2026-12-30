import { clampSerpDepth } from "@/server/lib/serp-results";

/**
 * LiteScrape bills a flat $0.15 per 1,000 successful requests (one request =
 * one call to any /api/<platform>/<endpoint> path) and does not bill failures.
 * https://litescrape.com/pricing
 */
export const LITESCRAPE_USD_PER_REQUEST = 0.00015;

/** Organic results one LiteScrape Google Search request can return. */
export const LITESCRAPE_ORGANIC_RESULTS_PER_REQUEST = 30;

/** Results each extra request past the first adds (num caps at 10). */
export const LITESCRAPE_ORGANIC_RESULTS_PER_EXTRA_REQUEST = 10;

/**
 * Requests needed for one organic SERP read at the given depth: `num` caps at
 * 10 and `pages` at 3 per request, so the first call reads 30 results and each
 * further ten results is one more call at the next `start` offset. Must match
 * `litescrapeSerpChunks(depth).length` (asserted in the tests).
 */
export function litescrapeSerpRequests(depth: number): number {
  const clamped = clampSerpDepth(depth);
  const extra = Math.max(
    0,
    Math.ceil(
      (clamped - LITESCRAPE_ORGANIC_RESULTS_PER_REQUEST) /
        LITESCRAPE_ORGANIC_RESULTS_PER_EXTRA_REQUEST,
    ),
  );
  return 1 + extra;
}

/** Upper bound of the raw USD cost of one organic SERP read. */
export function litescrapeSerpUsd(depth: number): number {
  return litescrapeSerpRequests(depth) * LITESCRAPE_USD_PER_REQUEST;
}
