import type { ResearchSpend } from "@/server/billing/researchSpend";
import { researchSerp } from "@/server/lib/organic-serps";
import {
  isSupportedLanguageCode,
  resolveMarket,
} from "@/shared/keyword-locations";
import type { SerpSource } from "./briefs";

const SERP_TIMEOUT_MS = 30_000;
const MAX_SERP_DEPTH = 10;

/** Primary subtag of a locale ("bg-BG" → "bg") when the SERP accepts it. */
export function localeLanguageCode(
  locale: string | null | undefined,
): string | null {
  if (!locale) return null;
  const primary = locale.trim().split(/[-_]/)[0]?.toLowerCase();
  return primary && isSupportedLanguageCode(primary) ? primary : null;
}

/**
 * Production SerpSource for content briefs: the live top-organic SERP through
 * the shared research provider, resolved against the project's market (or the
 * locale's language), recording each billed provider read with operation
 * `content_brief`.
 */
export function createContentSerpSource(options: {
  project: { locationCode: number; languageCode: string };
  locale?: string | null;
  spend?: ResearchSpend[];
  timeoutMs?: number;
}): SerpSource {
  const languageCode =
    localeLanguageCode(options.locale) ?? options.project.languageCode;
  const market = resolveMarket({ languageCode }, options.project);
  return {
    async fetchTopResults({ keyword, limit }) {
      const items = await researchSerp(
        {
          keyword,
          locationCode: market.locationCode,
          languageCode: market.languageCode,
          depth: Math.min(limit, MAX_SERP_DEPTH),
        },
        (provider, costUsd) => {
          if (costUsd > 0)
            options.spend?.push({
              provider,
              creditFeature: "keyword_research",
              operation: "content_brief",
              costUsd,
            });
        },
        AbortSignal.timeout(options.timeoutMs ?? SERP_TIMEOUT_MS),
      );
      return items.slice(0, limit).map((item) => ({
        position: item.rank_group ?? item.rank_absolute ?? null,
        title: item.title ?? null,
        link: item.url ?? null,
        displayed_link: item.breadcrumb ?? null,
        snippet: item.description ?? null,
      }));
    },
  };
}
