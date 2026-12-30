import { createServerFn } from "@tanstack/react-start";
import {
  billResearchSpend,
  type ResearchSpend,
} from "@/server/billing/researchSpend";
import { generateArticle } from "@/server/features/content/articles";
import { generateContentBrief as buildContentBrief } from "@/server/features/content/briefs";
import { createContentSerpSource } from "@/server/features/content/serpSource";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  generateContentArticleSchema,
  generateContentBriefSchema,
} from "@/types/schemas/content";

export const generateContentBrief = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(generateContentBriefSchema)
  .handler(async ({ data, context }) => {
    const spend: ResearchSpend[] = [];
    const source = createContentSerpSource({
      project: context.project,
      locale: data.locale ?? null,
      spend,
    });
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
