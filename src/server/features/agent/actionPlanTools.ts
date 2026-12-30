/**
 * SEO action-plan agent tools (SearchAtlas Atlas Agent / NEXT model).
 *
 * Grounded in docs/searchatlas/feature-map.md:
 * - §Atlas Agent: "the conversational AI SEO agent" that "reads your data and
 *   gives you an SEO action plan in plain words, with the most important fix
 *   first"; sample plans include "fix 6 weakest pages" and content work.
 * - §NEXT: the action list ranks what to fix by the customers each fix could
 *   bring in, showing "the most important fix first", and nothing changes
 *   without the user's approval.
 *
 * Agent-only wrappers, so the current project (and the latest audit) are
 * implicit and no ID comes from the model. They replace the MCP-registered
 * `audit_top_fixes` and `content_brief` tools inside chat; MCP clients keep
 * the catalog versions. Fixes come from `buildFixPack` (OTTO), and briefs
 * from `generateContentBrief` through the same production SERP wiring as
 * `src/serverFunctions/content.ts` (researchSerp + billResearchSpend).
 */
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { Activity } from "@/types/schemas/agent";
import {
  billResearchSpend,
  type ResearchSpend,
} from "@/server/billing/researchSpend";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  listAuditIssues,
  listAuditPages,
} from "@/server/features/audit/repositories/auditResultsQueries";
import {
  buildFixPack,
  type FixPackIssue,
  type FixPackPage,
} from "@/server/features/audit/services/fixPacks";
import {
  generateContentBrief,
  type ContentBriefResult,
  type SerpSource,
} from "@/server/features/content/briefs";
import { ProjectService } from "@/server/features/projects/services/ProjectService";
import { AppError, asAppError } from "@/server/lib/errors";
import { researchSerp } from "@/server/lib/organic-serps";
import { buildBillingCustomer, type ToolContext } from "@/server/mcp/context";
import { buildDashboardUrl } from "@/server/mcp/urls";
import { getIssueDescriptor } from "@/shared/audit-issues";
import { AuditStatus } from "@/shared/audit-status";
import {
  isSupportedLanguageCode,
  resolveMarket,
} from "@/shared/keyword-locations";
import { AUDIT_ROWS_MAX_PAGE_SIZE } from "@/types/schemas/audit";

const SERP_TIMEOUT_MS = 30_000;
const MAX_SERP_DEPTH = 10;
const DEFAULT_FIX_LIMIT = 10;
const MAX_FIX_LIMIT = 100;
const UNEXPECTED_FIX_FAILURE =
  "The audit fixes couldn't be loaded. Do not retry this call automatically.";
const UNEXPECTED_BRIEF_FAILURE =
  "The content brief couldn't be built. Do not retry this call automatically.";

/** Mirrors `AgentTool` in tools.ts; kept local to avoid a module cycle. */
export type ActionPlanTool = {
  detail?: (input: unknown) => string | undefined;
  title: string;
  changesProject?: boolean;
  run: (
    input: unknown,
    context: ToolContext,
    activity: Activity,
  ) => Promise<{
    text: string;
    images: { data: string; mimeType: string }[];
  }>;
};

/** Tool error text the agent can read and act on, never a thrown failure. */
function failureText(error: unknown, fallback: string): string {
  if (error instanceof z.ZodError) {
    const issues = error.issues.map((issue) => issue.message).join("; ");
    return `The tool input was invalid: ${issues}. Check the input schema.`;
  }
  return asAppError(error)?.message ?? fallback;
}

// ─── audit_top_fixes ────────────────────────────────────────────────────────

// Ranking covers the whole run (severity × affected pages), so pages and
// issues load in bounded batches like the fix-pack export does.
async function loadAllIssues(auditId: string): Promise<FixPackIssue[]> {
  const issues: FixPackIssue[] = [];
  for (let page = 1; ; page += 1) {
    const batch = await listAuditIssues(auditId, {
      page,
      pageSize: AUDIT_ROWS_MAX_PAGE_SIZE,
    });
    for (const row of batch) {
      issues.push({
        pageUrl: row.pageUrl,
        issueType: row.issueType,
        detailsJson: row.detailsJson,
      });
    }
    if (batch.length < AUDIT_ROWS_MAX_PAGE_SIZE) return issues;
  }
}

async function loadAllPages(auditId: string): Promise<FixPackPage[]> {
  const pages: FixPackPage[] = [];
  for (let page = 1; ; page += 1) {
    const { rows } = await listAuditPages(auditId, {
      page,
      pageSize: AUDIT_ROWS_MAX_PAGE_SIZE,
      sort: "url",
      order: "asc",
      status: "all",
      fetchClass: "all",
      missingAlt: "all",
    });
    for (const row of rows) {
      pages.push({
        url: row.url,
        title: row.title,
        metaDescription: row.metaDescription,
        h1Count: row.h1Count,
        wordCount: row.wordCount,
        imagesTotal: row.imagesTotal,
        imagesMissingAlt: row.imagesMissingAlt,
        statusCode: row.statusCode,
        responseTimeMs: row.responseTimeMs,
        crawlDepth: row.crawlDepth,
        isIndexable: row.isIndexable,
      });
    }
    if (rows.length < AUDIT_ROWS_MAX_PAGE_SIZE) return pages;
  }
}

const topFixesInput = z.object({
  auditId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Audit run of this project to read. Omit it for the project's most recent audit.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_FIX_LIMIT)
    .optional()
    .describe(`How many fixes to return (default ${DEFAULT_FIX_LIMIT}).`),
});

const contentBriefInput = z.object({
  keyword: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe("Keyword to build the content brief for."),
  locale: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .optional()
    .describe(
      'Optional locale such as "en-US" or "bg-BG". Its language sets the SERP language when supported; otherwise the project default market applies.',
    ),
});

// ─── content_brief ──────────────────────────────────────────────────────────

/** Primary subtag of a locale ("bg-BG" → "bg") when the SERP accepts it. */
function localeLanguageCode(locale: string | null | undefined): string | null {
  if (!locale) return null;
  const primary = locale.trim().split(/[-_]/)[0]?.toLowerCase();
  return primary && isSupportedLanguageCode(primary) ? primary : null;
}

/**
 * Production SERP source for the brief, matching `content.ts`: the project's
 * market (or the locale's language), live top-organic research, and each
 * billed read recorded as `content_brief` spend.
 */
function contentSerpSource(options: {
  project: { locationCode: number; languageCode: string };
  locale: string | null;
  spend: ResearchSpend[];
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
            options.spend.push({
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
}

function briefText(result: ContentBriefResult): string {
  const { skeleton } = result;
  const lines = [
    `Content brief for "${skeleton.keyword}"${skeleton.locale ? ` (${skeleton.locale})` : ""}. Analyzed ${skeleton.resultsAnalyzed} organic result${skeleton.resultsAnalyzed === 1 ? "" : "s"}.`,
    `H1: ${skeleton.h1}`,
    `Target word count: ${skeleton.targetWordCount} (${skeleton.targetWordCountBasis === "competitor_median" ? "competitor median" : "default"})`,
  ];
  if (skeleton.h2Candidates.length > 0) {
    lines.push("H2 candidates (most common across competing headings first):");
    for (const candidate of skeleton.h2Candidates) {
      lines.push(
        `- ${candidate.text} — ${candidate.frequency} competing heading${candidate.frequency === 1 ? "" : "s"}`,
      );
    }
  }
  if (skeleton.entities.length > 0) {
    lines.push(
      `Entities: ${skeleton.entities.map((entity) => entity.name).join(", ")}`,
    );
  }
  if (skeleton.competingHeadings.length > 0) {
    lines.push(
      "Competing headings:",
      ...skeleton.competingHeadings.map((heading) => `- ${heading}`),
    );
  }
  for (const warning of skeleton.warnings) lines.push(`Warning: ${warning}`);
  if (result.status === "enriched") {
    lines.push(
      "LLM enrichment: applied",
      `Enriched H1: ${result.brief.h1}`,
      `Enriched H2 outline: ${result.brief.h2.join("; ")}`,
      `Enriched entities: ${result.brief.entities.join(", ") || "none"}`,
      `Enriched target word count: ${result.brief.targetWordCount}`,
    );
  } else {
    lines.push(
      `LLM enrichment: unavailable (${result.reason}). ${result.message}`,
    );
  }
  return [...lines, JSON.stringify(result)].join("\n");
}

export function createActionPlanTools(projectId: string) {
  const tools: ToolSet = {};
  const actions = new Map<string, ActionPlanTool>();

  tools.audit_top_fixes = tool({
    description:
      "Return the most important fixes for this project's latest site audit, the most important fix first. Each fix gives the page URL, what to change, the issue type and the exact suggested value to apply, ranked by severity and the number of affected pages. Defaults to the top 10; pass limit for more, or auditId for another audit of this project. Uses no credits. Get every issue with get_audit_issues.",
    inputSchema: topFixesInput,
    deferLoading: true,
  });
  actions.set("audit_top_fixes", {
    title: "Top audit fixes",
    async run(input, context, item) {
      try {
        const { auditId, limit = DEFAULT_FIX_LIMIT } =
          topFixesInput.parse(input);
        const audit = auditId
          ? await AuditRepository.getAuditForProject(auditId, projectId)
          : await AuditRepository.getLatestAuditForProject(projectId);
        if (!audit) {
          return {
            text: auditId
              ? `Audit ${auditId} was not found in this project, so there are no fixes to report.`
              : "No audits exist for this project yet, so there are no fixes to report. Start one with run_site_audit.",
            images: [],
          };
        }
        if (audit.status === AuditStatus.Running) {
          return {
            text: `Audit ${audit.id} is still running; fixes are available when it finishes. Poll get_audit_status.`,
            images: [],
          };
        }
        const [issues, pages] = await Promise.all([
          loadAllIssues(audit.id),
          loadAllPages(audit.id),
        ]);
        const pack = buildFixPack({ runId: audit.id, issues, pages });
        const total = pack.fixes.length;
        const fixes = pack.fixes.slice(0, limit);
        const structured = JSON.stringify({ auditId: audit.id, total, fixes });
        if (total === 0) {
          return {
            text: `Audit ${audit.id} found no fixable issues across ${audit.pagesCrawled} crawled page${audit.pagesCrawled === 1 ? "" : "s"}.\n${structured}`,
            images: [],
          };
        }
        item.url = buildDashboardUrl(
          context.auth.baseUrl,
          `/p/${projectId}/audit`,
          { auditId: audit.id },
        );
        const fixLines = fixes.flatMap((fix, index) => {
          const title =
            getIssueDescriptor(fix.issueType)?.title ?? fix.issueType;
          return [
            `${index + 1}. [${fix.severity}] ${title} (${fix.issueType}) — priority ${fix.priority} — ${fix.pageUrl}`,
            `   What to change: ${fix.instruction}`,
            `   Suggested value: ${fix.suggestedValue}`,
          ];
        });
        const footer =
          fixes.length < total
            ? `Showing the top ${fixes.length} of ${total} fixes. Pass a higher limit to see more, or call get_audit_issues for every issue.`
            : "Apply them in this order.";
        return {
          text: [
            `Audit ${audit.id} (${audit.startUrl}): ${total} fix${total === 1 ? "" : "es"}, most important fix first.`,
            ...fixLines,
            footer,
            structured,
          ].join("\n"),
          images: [],
        };
      } catch (error) {
        item.failed = true;
        return { text: failureText(error, UNEXPECTED_FIX_FAILURE), images: [] };
      }
    },
  });

  tools.content_brief = tool({
    description:
      "Build an SEO content brief for a keyword from the top organic Google results: H1, H2 candidates ranked by how many competing headings use them, entities, competing headings and a target word count. Returns the SERP-derived skeleton; when an LLM provider is configured it also returns a refined brief, otherwise the result says why LLM enrichment is unavailable. Uses one live SERP read billed for content_brief. For keyword ideas first, use research_keywords.",
    inputSchema: contentBriefInput,
    deferLoading: true,
  });
  actions.set("content_brief", {
    title: "Content brief",
    async run(input, context, item) {
      const spend: ResearchSpend[] = [];
      try {
        const { keyword, locale } = contentBriefInput.parse(input);
        const project = await ProjectService.getAccessibleProject(
          context.auth,
          projectId,
        );
        if (!project)
          throw new AppError(
            "NOT_FOUND",
            "This project isn't available to you, so no content brief was built.",
          );
        const source = contentSerpSource({
          project,
          locale: locale ?? null,
          spend,
        });
        const result = await generateContentBrief(
          { keyword, locale: locale ?? null },
          source,
        );
        return { text: briefText(result), images: [] };
      } catch (error) {
        item.failed = true;
        return {
          text: failureText(error, UNEXPECTED_BRIEF_FAILURE),
          images: [],
        };
      } finally {
        if (spend.length > 0)
          await billResearchSpend(
            buildBillingCustomer(context.auth, projectId),
            spend,
          );
      }
    },
  });

  return { tools, actions };
}
