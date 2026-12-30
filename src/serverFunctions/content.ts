import { createServerFn } from "@tanstack/react-start";
import {
  billResearchSpend,
  type ResearchSpend,
} from "@/server/billing/researchSpend";
import { generateArticle } from "@/server/features/content/articles";
import {
  generateContentBrief as buildContentBrief,
  type SerpSource,
} from "@/server/features/content/briefs";
import { researchSerp } from "@/server/lib/organic-serps";
import {
  isSupportedLanguageCode,
  resolveMarket,
} from "@/shared/keyword-locations";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  generateContentArticleSchema,
  generateContentBriefSchema,
} from "@/types/schemas/content";

const SERP_TIMEOUT_MS = 30_000;
const MAX_SERP_DEPTH = 10;

/** Primary subtag of a locale ("bg-BG" → "bg") when the SERP accepts it. */
function localeLanguageCode(locale: string | null | undefined): string | null {
  if (!locale) return null;
  const primary = locale.trim().split(/[-_]/)[0]?.toLowerCase();
  return primary && isSupportedLanguageCode(primary) ? primary : null;
}

export const generateContentBrief = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(generateContentBriefSchema)
  .handler(async ({ data, context }) => {
    const languageCode =
      localeLanguageCode(data.locale) ?? context.project.languageCode;
    const market = resolveMarket({ languageCode }, context.project);
    const spend: ResearchSpend[] = [];
    const source: SerpSource = {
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
              spend.push({
                provider,
                creditFeature: "keyword_research",
                operation: "content_brief",
                costUsd,
              });
          },
          AbortSignal.timeout(SERP_TIMEOUT_MS),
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
    try {
      return await buildContentBrief(
        { keyword: data.keyword, locale: data.locale ?? null },
        source,
      );
    } finally {
      await billResearchSpend(context, spend);
    }
  });

export const generateContentArticle = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(generateContentArticleSchema)
  .handler(({ data }) => generateArticle(data.brief));
