import { z } from "zod";
import { getScrappa, scrappaData } from "@/server/lib/scrappa/client";
import { SCRAPPA_USD_PER_CALL } from "@/server/lib/scrappa/pricing";
import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import {
  backlinksSummaryItemSchema,
  backlinksItemSchema,
  referringDomainItemSchema,
  type BacklinksSummaryItem,
  type BacklinksItem,
  type ReferringDomainItem,
} from "@/server/lib/dataforseo/backlinks";
import { AppError } from "@/server/lib/errors";

/**
 * Ubersuggest's backlink summary + up to 100 backlinks (one per referring
 * domain) fills the DataForSEO summary, rows and referring-domains shapes.
 * Scores are the provider's own 0-100 scales (domain_score / page_score /
 * spam_score), not DataForSEO's 0-1000 `rank`.
 */

const scrappaBacklinkSchema = z
  .object({
    url_from: z.string().nullish(),
    url_to: z.string().nullish(),
    title: z.string().nullish(),
    anchor: z.string().nullish(),
    nofollow: z.boolean().nullish(),
    page_score: z.number().nullish(),
    domain_score: z.number().nullish(),
    spam_score: z.number().nullish(),
    first_seen: z.string().nullish(),
    last_seen: z.string().nullish(),
  })
  .passthrough();

const scrappaBacklinksPayloadSchema = z
  .object({
    domain: z.string().nullish(),
    found: z.boolean().nullish(),
    summary: z
      .object({
        domain_score: z.number().nullish(),
        backlinks: z.number().nullish(),
        referring_domains: z.number().nullish(),
        referring_domains_gov_edu: z.number().nullish(),
        follow_backlinks: z.number().nullish(),
        nofollow_backlinks: z.number().nullish(),
      })
      .passthrough()
      .nullish(),
    backlinks: z.array(scrappaBacklinkSchema).nullish(),
  })
  .passthrough();

export type ScrappaBacklinksPayload = z.infer<
  typeof scrappaBacklinksPayloadSchema
>;

export function parseScrappaBacklinks(json: unknown): ScrappaBacklinksPayload {
  const parsed = scrappaBacklinksPayloadSchema.safeParse(scrappaData(json));
  if (!parsed.success) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Search data provider returned an unexpected response.",
      { provider: "scrappa" },
    );
  }
  return parsed.data;
}

function hostnameOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * Only a bare domain can go to this endpoint; a URL, subfolder or wildcard
 * target stays on DataForSEO.
 */
export function isDomainTarget(target: string): boolean {
  const trimmed = target.trim().toLowerCase();
  return (
    trimmed.length > 0 &&
    !trimmed.includes("/") &&
    !trimmed.includes(" ") &&
    !trimmed.includes("*") &&
    /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(trimmed)
  );
}

export function mapScrappaBacklinksSummary(
  target: string,
  payload: ScrappaBacklinksPayload,
): BacklinksSummaryItem {
  const summary = payload.summary ?? {};
  return backlinksSummaryItemSchema.parse({
    target,
    rank: summary.domain_score ?? null,
    backlinks: summary.backlinks ?? null,
    referring_domains: summary.referring_domains ?? null,
  });
}

export function mapScrappaBacklinksRows(
  payload: ScrappaBacklinksPayload,
): BacklinksItem[] {
  return (payload.backlinks ?? []).map((link) =>
    backlinksItemSchema.parse({
      item_type: "backlink",
      domain_from: hostnameOf(link.url_from),
      url_from: link.url_from ?? null,
      url_to: link.url_to ?? null,
      anchor: link.anchor ?? null,
      dofollow: link.nofollow == null ? null : !link.nofollow,
      rank: link.page_score ?? null,
      page_from_rank: link.page_score ?? null,
      domain_from_rank: link.domain_score ?? null,
      backlink_spam_score: link.spam_score ?? null,
      backlinks_spam_score: link.spam_score ?? null,
      first_seen: link.first_seen ?? null,
      last_seen: link.last_seen ?? null,
    }),
  );
}

/**
 * Ubersuggest returns one link per referring domain, so a referring-domains
 * row carries the domain, its score and first seen — no link count
 * (`backlinks` stays absent rather than a made-up number).
 */
export function mapScrappaReferringDomains(
  payload: ScrappaBacklinksPayload,
): ReferringDomainItem[] {
  return (payload.backlinks ?? []).map((link) =>
    referringDomainItemSchema.parse({
      domain: hostnameOf(link.url_from),
      rank: link.domain_score ?? null,
      first_seen: link.first_seen ?? null,
    }),
  );
}

function billingFor(billable: boolean) {
  return {
    path: ["backlinks", "scrappa"],
    costUsd: billable ? SCRAPPA_USD_PER_CALL : 0,
  };
}

export async function fetchScrappaBacklinksSummary(input: {
  target: string;
}): Promise<DataforseoApiResponse<BacklinksSummaryItem>> {
  const { json, billable } = await getScrappa("/ubersuggest/backlinks", {
    domain: input.target,
  });
  return {
    data: mapScrappaBacklinksSummary(input.target, parseScrappaBacklinks(json)),
    billing: billingFor(billable),
  };
}

export async function fetchScrappaBacklinksRows(input: {
  target: string;
  limit?: number;
}): Promise<
  DataforseoApiResponse<{ items: BacklinksItem[]; totalCount: number | null }>
> {
  const { json, billable } = await getScrappa("/ubersuggest/backlinks", {
    domain: input.target,
  });
  const payload = parseScrappaBacklinks(json);
  const rows = mapScrappaBacklinksRows(payload);
  return {
    data: {
      items: input.limit == null ? rows : rows.slice(0, input.limit),
      totalCount: payload.summary?.backlinks ?? rows.length,
    },
    billing: billingFor(billable),
  };
}

export async function fetchScrappaReferringDomains(input: {
  target: string;
  limit?: number;
}): Promise<
  DataforseoApiResponse<{
    items: ReferringDomainItem[];
    totalCount: number | null;
  }>
> {
  const { json, billable } = await getScrappa("/ubersuggest/backlinks", {
    domain: input.target,
  });
  const payload = parseScrappaBacklinks(json);
  const domains = mapScrappaReferringDomains(payload);
  return {
    data: {
      items: input.limit == null ? domains : domains.slice(0, input.limit),
      totalCount: payload.summary?.referring_domains ?? domains.length,
    },
    billing: billingFor(billable),
  };
}
