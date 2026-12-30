import { z } from "zod";
import {
  serpSnapshotItemSchema,
  type SerpLiveItem,
} from "@/server/lib/dataforseo/serp";
import { AppError } from "@/server/lib/errors";

function hostnameOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The host DataForSEO would report in `domain`, read off the result link. */
function domainFor(link: string | null | undefined): string | null {
  return hostnameOf(link);
}

/**
 * One LiteScrape organic result, as `/api/google/search` returns it. Extra
 * keys (favicon, sitelinks, snippet_highlighted_words) pass through, so the
 * mapper keeps the fields DataForSEO's snapshot schema reads.
 */
export const litescrapeOrganicResultSchema = z
  .object({
    position: z.number().nullish(),
    position_absolute: z.number().nullish(),
    title: z.string().nullish(),
    link: z.string().nullish(),
    displayed_link: z.string().nullish(),
    snippet: z.string().nullish(),
  })
  .passthrough();

export const litescrapeGoogleSearchSchema = z
  .object({
    organic_results: z.array(litescrapeOrganicResultSchema),
    ai_overview: z
      .object({
        text_blocks: z.array(z.unknown()).nullish(),
        references: z.array(z.unknown()).nullish(),
      })
      .nullish(),
  })
  .passthrough();

export type LitescrapeGoogleSearch = z.infer<
  typeof litescrapeGoogleSearchSchema
>;

/**
 * LiteScrape organic results → DataForSEO `google-organic-live-advanced`
 * items. The fields DataForSEO adds that LiteScrape has no source for (etv,
 * estimated_paid_traffic_cost, backlinks_info, rank_changes) stay absent, which
 * the snapshot schema already allows.
 */
export function mapLitescrapeOrganicResults(
  results: z.infer<typeof litescrapeOrganicResultSchema>[],
): SerpLiveItem[] {
  return results.map((result, index) => {
    const position = result.position ?? index + 1;
    return serpSnapshotItemSchema.parse({
      type: "organic",
      rank_group: position,
      rank_absolute: result.position_absolute ?? position,
      domain: domainFor(result.link),
      title: result.title ?? null,
      url: result.link ?? null,
      description: result.snippet ?? null,
      breadcrumb: result.displayed_link ?? null,
    });
  });
}

export function parseLitescrapeGoogleSearch(
  json: unknown,
): LitescrapeGoogleSearch {
  const parsed = litescrapeGoogleSearchSchema.safeParse(json);
  if (!parsed.success) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Search data provider returned an unexpected response.",
      { provider: "litescrape" },
    );
  }
  return parsed.data;
}
