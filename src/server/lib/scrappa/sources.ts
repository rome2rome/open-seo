import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import {
  fetchBacklinksRows,
  fetchBacklinksSummary,
  fetchReferringDomains,
} from "@/server/lib/dataforseo/backlinks";
import type {
  BacklinksItem,
  BacklinksSummaryItem,
  ReferringDomainItem,
} from "@/server/lib/dataforseo/backlinks";
import { fetchAdsSearchVolume } from "@/server/lib/dataforseo/google-ads";
import type { AdsKeywordItem } from "@/server/lib/dataforseo/google-ads";
import { fetchKeywordOverview } from "@/server/lib/dataforseo/labs";
import type { LabsKeywordDataItem } from "@/server/lib/dataforseo/labs";
import {
  fetchScrappaBacklinksRows,
  fetchScrappaBacklinksSummary,
  fetchScrappaReferringDomains,
} from "@/server/lib/scrappa/backlinks";
import {
  fetchScrappaAdsSearchVolume,
  fetchScrappaKeywordOverview,
} from "@/server/lib/scrappa/keywords";
import {
  backlinksTargetServable,
  scrappaKeywordVolumeEnabled,
} from "@/server/lib/scrappa/dispatch";

export type { BacklinksSummaryItem };

/**
 * DataForSEO-sourced fallbacks wrapped with the Scrappa opt-in: each fetcher
 * takes the same input as its DataForSEO counterpart and keeps the DataForSEO
 * estimate at the metering seam (an upper bound; Scrappa settles far lower).
 */
export async function backlinksSummarySource(
  input: Parameters<typeof fetchBacklinksSummary>[0],
): Promise<DataforseoApiResponse<BacklinksSummaryItem>> {
  if (await backlinksTargetServable(input.target)) {
    return fetchScrappaBacklinksSummary(input);
  }
  return fetchBacklinksSummary(input);
}

export async function backlinksRowsSource(
  input: Parameters<typeof fetchBacklinksRows>[0],
): Promise<
  DataforseoApiResponse<{ items: BacklinksItem[]; totalCount: number | null }>
> {
  // Filters, ordering, paging, status and the as_is grouping have no Scrappa
  // equivalent: those reads stay on DataForSEO.
  const scrappa =
    (await backlinksTargetServable(input.target)) &&
    !input.filters?.length &&
    !input.orderBy?.length &&
    (input.offset ?? 0) === 0 &&
    input.status == null &&
    (input.mode ?? "one_per_domain") === "one_per_domain";
  if (scrappa) {
    return fetchScrappaBacklinksRows(input);
  }
  return fetchBacklinksRows(input);
}

export async function referringDomainsSource(
  input: Parameters<typeof fetchReferringDomains>[0],
): Promise<
  DataforseoApiResponse<{
    items: ReferringDomainItem[];
    totalCount: number | null;
  }>
> {
  const scrappa =
    (await backlinksTargetServable(input.target)) &&
    !input.filters?.length &&
    !input.orderBy?.length &&
    (input.offset ?? 0) === 0;
  if (scrappa) {
    return fetchScrappaReferringDomains(input);
  }
  return fetchReferringDomains(input);
}

export async function adsSearchVolumeSource(
  input: Parameters<typeof fetchAdsSearchVolume>[0],
): Promise<DataforseoApiResponse<AdsKeywordItem[]>> {
  if (await scrappaKeywordVolumeEnabled()) {
    return fetchScrappaAdsSearchVolume(input);
  }
  return fetchAdsSearchVolume(input);
}

export async function keywordOverviewSource(
  input: Parameters<typeof fetchKeywordOverview>[0],
): Promise<DataforseoApiResponse<LabsKeywordDataItem[]>> {
  if (await scrappaKeywordVolumeEnabled()) {
    return fetchScrappaKeywordOverview(input);
  }
  return fetchKeywordOverview(input);
}
