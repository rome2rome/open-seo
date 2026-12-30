import { z } from "zod";
import { getScrappa, scrappaData } from "@/server/lib/scrappa/client";
import { SCRAPPA_USD_PER_CALL } from "@/server/lib/scrappa/pricing";
import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import type { AdsKeywordItem } from "@/server/lib/dataforseo/google-ads";
import type { LabsKeywordDataItem } from "@/server/lib/dataforseo/labs";
import { AppError } from "@/server/lib/errors";

/** Ubersuggest bulk metrics: up to 10 keywords per credit. */
export const SCRAPPA_KEYWORDS_PER_CALL = 10;

const scrappaKeywordSchema = z
  .object({
    keyword: z.string(),
    volume: z.number().nullish(),
    cpc: z.number().nullish(),
    competition: z.number().nullish(),
    seo_difficulty: z.number().nullish(),
    paid_difficulty: z.number().nullish(),
    updated_at: z.string().nullish(),
  })
  .passthrough();

const scrappaKeywordBulkSchema = z
  .object({
    location: z.number().nullish(),
    language: z.string().nullish(),
    keywords: z.array(scrappaKeywordSchema),
  })
  .passthrough();

export type ScrappaKeywordMetric = z.infer<typeof scrappaKeywordSchema>;

export function parseScrappaKeywordBulk(json: unknown): ScrappaKeywordMetric[] {
  const parsed = scrappaKeywordBulkSchema.safeParse(scrappaData(json));
  if (!parsed.success) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Search data provider returned an unexpected response.",
      { provider: "scrappa" },
    );
  }
  return parsed.data.keywords;
}

function competitionLevel(competition: number | null | undefined) {
  if (competition == null) return null;
  if (competition < 0.34) return "LOW";
  if (competition < 0.67) return "MEDIUM";
  return "HIGH";
}

/** Ubersuggest metrics as a Google Ads `search_volume` item. */
export function toAdsKeywordItem(metric: ScrappaKeywordMetric): AdsKeywordItem {
  return {
    keyword: metric.keyword,
    search_volume: metric.volume ?? null,
    cpc: metric.cpc ?? null,
    competition: competitionLevel(metric.competition),
    competition_index:
      metric.competition == null ? null : Math.round(metric.competition * 100),
    monthly_searches: null,
  };
}

/** Ubersuggest metrics as a Labs `keyword_overview` item. */
export function toLabsKeywordItem(
  metric: ScrappaKeywordMetric,
): LabsKeywordDataItem {
  return {
    keyword: metric.keyword,
    keyword_info: {
      search_volume: metric.volume ?? null,
      cpc: metric.cpc ?? null,
      competition: metric.competition ?? null,
      competition_level: competitionLevel(metric.competition),
    },
    keyword_properties: { keyword_difficulty: metric.seo_difficulty ?? null },
    search_intent_info: null,
  };
}

/**
 * Ubersuggest's location ids match DataForSEO's for the markets it covers
 * (2840 = United States); an uncovered market answers an empty keyword list
 * with billed/found false, which maps to no metrics.
 */
async function bulkMetrics(
  keywords: string[],
  locationCode: number,
  languageCode: string,
): Promise<{ metrics: ScrappaKeywordMetric[]; billableCalls: number }> {
  const unique = [...new Set(keywords.map((k) => k.trim()).filter(Boolean))];
  const metrics: ScrappaKeywordMetric[] = [];
  let billableCalls = 0;
  for (let i = 0; i < unique.length; i += SCRAPPA_KEYWORDS_PER_CALL) {
    const batch = unique.slice(i, i + SCRAPPA_KEYWORDS_PER_CALL);
    const { json, billable } = await getScrappa("/ubersuggest/keyword/bulk", {
      keywords: batch.join(","),
      location: locationCode,
      language: languageCode,
    });
    if (billable) billableCalls += 1;
    metrics.push(...parseScrappaKeywordBulk(json));
  }
  return { metrics, billableCalls };
}

export async function fetchScrappaAdsSearchVolume(input: {
  keywords: string[];
  locationCode: number;
  languageCode: string;
}): Promise<DataforseoApiResponse<AdsKeywordItem[]>> {
  const { metrics, billableCalls } = await bulkMetrics(
    input.keywords,
    input.locationCode,
    input.languageCode,
  );
  return {
    data: metrics.map(toAdsKeywordItem),
    billing: {
      path: ["keywords_data", "scrappa"],
      costUsd: billableCalls * SCRAPPA_USD_PER_CALL,
    },
  };
}

export async function fetchScrappaKeywordOverview(input: {
  keywords: string[];
  locationCode: number;
  languageCode: string;
}): Promise<DataforseoApiResponse<LabsKeywordDataItem[]>> {
  const { metrics, billableCalls } = await bulkMetrics(
    input.keywords,
    input.locationCode,
    input.languageCode,
  );
  return {
    data: metrics.map(toLabsKeywordItem),
    billing: {
      path: ["dataforseo_labs", "scrappa"],
      costUsd: billableCalls * SCRAPPA_USD_PER_CALL,
    },
  };
}
