import { z } from "zod";
import {
  billResearchSpend,
  type ResearchSpend,
} from "@/server/billing/researchSpend";
import { generateArticle } from "@/server/features/content/articles";
import {
  generateContentBrief,
  type ContentBrief,
  type ContentBriefSkeleton,
  type LlmUnavailableReason,
} from "@/server/features/content/briefs";
import type { CoverageReport } from "@/server/features/content/coverage";
import { createContentSerpSource } from "@/server/features/content/serpSource";
import { AppError } from "@/server/lib/errors";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import {
  looseObjectOutputSchema,
  optionalMetaOutputSchema,
} from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import { toolErrorMessage } from "@/server/mcp/tool-error-message";

const inputSchema = {
  projectId: projectIdSchema,
  keyword: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe(
      "Keyword to build the content brief for. The brief is derived from the top organic Google results for this keyword.",
    ),
  locale: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .optional()
    .describe(
      'Optional locale such as "en-US" or "bg-BG". Its language sets the SERP language when supported; otherwise the project default market applies.',
    ),
  includeArticle: z
    .boolean()
    .optional()
    .describe(
      "Draft a Markdown article from the brief and score its coverage. Default false. Needs an LLM provider (OPENROUTER_API_KEY); when the gate is closed the article is skipped and a note explains why.",
    ),
} as const;

type Args = z.infer<z.ZodObject<typeof inputSchema>>;

const headingCandidateOutput = z.looseObject({
  text: z.string(),
  frequency: z.number(),
  derivedFrom: z.array(z.string()),
});

const entityCandidateOutput = z.looseObject({
  name: z.string(),
  frequency: z.number(),
});

const briefOutput = z.looseObject({
  status: z.enum(["enriched", "unavailable"]),
  keyword: z.string(),
  locale: z.string().nullable(),
  h1: z.string(),
  h2Candidates: z.array(headingCandidateOutput),
  entities: z.array(entityCandidateOutput),
  targetWordCount: z.number(),
  targetWordCountBasis: z.enum(["competitor_median", "default"]),
  competingHeadings: z.array(z.string()),
  resultsAnalyzed: z.number(),
  warnings: z.array(z.string()),
  enriched: z
    .looseObject({
      h1: z.string(),
      h2: z.array(z.string()),
      entities: z.array(z.string()),
      targetWordCount: z.number(),
      competingHeadings: z.array(z.string()),
    })
    .optional(),
  note: z.string().optional(),
  reason: z.enum(["needs_openrouter_key", "llm_unavailable"]).optional(),
});

const coverageSectionOutput = z.looseObject({
  matched: z.array(z.string()),
  missing: z.array(z.string()),
  score: z.number(),
});

const coverageOutput = z.looseObject({
  overallScore: z.number(),
  h2Coverage: coverageSectionOutput,
  entityCoverage: coverageSectionOutput,
  wordCount: z.looseObject({
    actual: z.number(),
    target: z.number(),
    status: z.enum(["short", "met", "over"]),
    score: z.number(),
  }),
  summary: z.string(),
});

const articleOutput = z.looseObject({
  status: z.enum(["ok", "unavailable"]),
  articleMarkdown: z.string().optional(),
  coverageReport: coverageOutput.optional(),
  reason: z.enum(["needs_openrouter_key", "llm_unavailable"]).optional(),
  message: z.string().optional(),
});

const outputSchema = z.looseObject({
  keyword: z.string().optional(),
  brief: briefOutput.optional(),
  article: articleOutput.optional(),
  status: z.literal("error").optional(),
  error: looseObjectOutputSchema.optional(),
  ...optionalMetaOutputSchema,
});

const EMPTY_KEYWORD_MESSAGE = "Enter a keyword to build a content brief.";

const ARTICLE_SKIPPED_GATE_CLOSED_MESSAGE =
  "Article generation was skipped because LLM access is not configured on this deployment (OPENROUTER_API_KEY is not set).";

const ARTICLE_SKIPPED_BRIEF_UNAVAILABLE_MESSAGE =
  "Article generation was skipped because LLM brief enrichment was unavailable for this request.";

type ArticleSummary =
  | { status: "ok"; articleMarkdown: string; coverageReport: CoverageReport }
  | {
      status: "unavailable";
      reason: LlmUnavailableReason;
      message: string;
    };

type BriefSummary =
  | (ContentBriefSkeleton & { status: "enriched"; enriched: ContentBrief })
  | (ContentBriefSkeleton & {
      status: "unavailable";
      note: string;
      reason: LlmUnavailableReason;
    });

function errorResult(
  meta: ReturnType<typeof buildProjectMeta>,
  code: string,
  message: string,
) {
  return {
    ...mcpResponse({
      text: message,
      meta,
      structuredContent: {
        status: "error" as const,
        error: { code, message },
      },
    }),
    isError: true,
  };
}

/**
 * The enriched brief carries the outline the article should follow; map it
 * back onto the skeleton shape that article generation and coverage scoring
 * consume.
 */
function articleBriefFrom(
  enriched: ContentBrief,
  skeleton: ContentBriefSkeleton,
): ContentBriefSkeleton {
  return {
    ...skeleton,
    h1: enriched.h1,
    h2Candidates: enriched.h2.map((text) => ({
      text,
      frequency: 1,
      derivedFrom: [],
    })),
    entities: enriched.entities.map((name) => ({ name, frequency: 1 })),
    targetWordCount: enriched.targetWordCount,
    competingHeadings:
      enriched.competingHeadings.length > 0
        ? enriched.competingHeadings
        : skeleton.competingHeadings,
  };
}

function formatBriefText(brief: BriefSummary): string[] {
  const lines = [
    `Content brief for "${brief.keyword}"${brief.locale ? ` (${brief.locale})` : ""}. Analyzed ${brief.resultsAnalyzed} organic result${brief.resultsAnalyzed === 1 ? "" : "s"}.`,
    "",
    `H1: ${brief.h1}`,
    `Target word count: ${brief.targetWordCount} (${brief.targetWordCountBasis === "competitor_median" ? "competitor median" : "default"})`,
  ];
  if (brief.warnings.length > 0) {
    lines.push("", "Warnings:", ...brief.warnings.map((w) => `- ${w}`));
  }
  lines.push(
    "",
    "H2 candidates (most common across competing headings first):",
  );
  if (brief.h2Candidates.length === 0) lines.push("- none");
  else {
    for (const candidate of brief.h2Candidates) {
      lines.push(
        `- ${candidate.text} — ${candidate.frequency} of ${brief.resultsAnalyzed} competing heading${brief.resultsAnalyzed === 1 ? "" : "s"}`,
      );
    }
  }
  lines.push("", "Entities:");
  if (brief.entities.length === 0) lines.push("- none");
  else {
    for (const entity of brief.entities) {
      lines.push(
        `- ${entity.name} — mentioned in ${entity.frequency} result${entity.frequency === 1 ? "" : "s"}`,
      );
    }
  }
  lines.push("", "Competing headings:");
  if (brief.competingHeadings.length === 0) lines.push("- none");
  else lines.push(...brief.competingHeadings.map((h) => `- ${h}`));
  lines.push("");
  if (brief.status === "enriched") {
    lines.push(
      "LLM enrichment: applied",
      `Enriched H1: ${brief.enriched.h1}`,
      `Enriched target word count: ${brief.enriched.targetWordCount}`,
      "Enriched H2 outline:",
      ...brief.enriched.h2.map((h) => `- ${h}`),
      `Enriched entities: ${brief.enriched.entities.join(", ") || "none"}`,
    );
  } else {
    lines.push(`Note: ${brief.note}`);
  }
  return lines;
}

function formatArticleText(article: ArticleSummary): string[] {
  if (article.status === "ok") {
    return [
      "",
      "## Article",
      "",
      article.articleMarkdown,
      "",
      `Coverage: ${article.coverageReport.summary}`,
    ];
  }
  return ["", `Article: unavailable — ${article.message}`];
}

export const contentBriefTool = {
  name: "content_brief",
  config: {
    title: "Build content brief",
    description:
      "Build an SEO content brief for a keyword from the top organic Google results: H1, H2 candidates ranked by how many competing headings use them, entities, competing headings, and a target word count. Returns the SERP-derived brief skeleton; when an LLM provider is configured it also returns a refined brief under brief.enriched, otherwise brief carries a note that LLM enrichment is disabled. Set includeArticle=true to also draft a Markdown article from the brief with a coverage score against its H2s, entities and word count. Uses one live SERP read with credits billed for content_brief, plus LLM credits when enrichment or the article runs. For keyword ideas first, use research_keywords.",
    inputSchema,
    outputSchema,
    annotations: {
      readOnlyHint: false,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(async (args: Args, context) => {
    const meta = buildProjectMeta(
      context,
      args.projectId,
      `/p/${args.projectId}/content`,
    );
    const keyword = args.keyword.trim().replace(/\s+/g, " ");
    if (!keyword) {
      return errorResult(meta, "VALIDATION_ERROR", EMPTY_KEYWORD_MESSAGE);
    }

    const spend: ResearchSpend[] = [];
    try {
      const source = createContentSerpSource({
        project: context.project,
        locale: args.locale ?? null,
        spend,
      });
      const briefResult = await generateContentBrief(
        { keyword, locale: args.locale ?? null },
        source,
      );

      let article: ArticleSummary | undefined;
      if (args.includeArticle) {
        if (briefResult.status === "enriched") {
          const articleResult = await generateArticle(
            articleBriefFrom(briefResult.brief, briefResult.skeleton),
          );
          article =
            articleResult.status === "ok"
              ? {
                  status: "ok",
                  articleMarkdown: articleResult.articleMarkdown,
                  coverageReport: articleResult.coverageReport,
                }
              : {
                  status: "unavailable",
                  reason: articleResult.reason,
                  message: articleResult.message,
                };
        } else {
          article = {
            status: "unavailable",
            reason: briefResult.reason,
            message:
              briefResult.reason === "needs_openrouter_key"
                ? ARTICLE_SKIPPED_GATE_CLOSED_MESSAGE
                : ARTICLE_SKIPPED_BRIEF_UNAVAILABLE_MESSAGE,
          };
        }
      }

      const brief: BriefSummary =
        briefResult.status === "enriched"
          ? {
              status: "enriched",
              ...briefResult.skeleton,
              enriched: briefResult.brief,
            }
          : {
              status: "unavailable",
              ...briefResult.skeleton,
              note: briefResult.message,
              reason: briefResult.reason,
            };

      const lines = formatBriefText(brief);
      if (article) lines.push(...formatArticleText(article));

      return mcpResponse({
        text: lines.join("\n"),
        meta,
        structuredContent: outputSchema.parse({
          keyword,
          brief,
          ...(article ? { article } : {}),
        }),
      });
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return errorResult(meta, error.code, toolErrorMessage(error));
    } finally {
      await billResearchSpend(context.billing, spend);
    }
  }),
};
