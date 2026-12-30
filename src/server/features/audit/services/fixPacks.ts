/**
 * Fix packs: one audit run turned into an ordered, actionable list of fixes
 * plus markdown and JSON export renderers.
 *
 * Follows the OTTO model in `fixRecommendations.ts`: `rankFixRecommendations`
 * orders issue types by severity × affected pages so the most important fix
 * comes first, and `suggestFixValue` builds the exact value to apply on each
 * page. Unknown issue types (no recommendation) are skipped, never thrown on.
 * Pure module: no DB, no network, safe to unit test with fixtures.
 */
import { sort } from "remeda";
import { z } from "zod";
import {
  getIssueDescriptor,
  type AuditIssueType,
  type IssueSeverity,
} from "@/shared/audit-issues";
import {
  rankFixRecommendations,
  suggestFixValue,
  type FixPageData,
} from "../fixRecommendations";

/** Export formats the fix pack renders to. */
export type FixPackFormat = "markdown" | "json";

/** One `audit_pages` row (the columns a fix template reads). */
export interface FixPackPage {
  url: string;
  title?: string | null;
  metaDescription?: string | null;
  h1Count?: number | null;
  wordCount?: number | null;
  imagesTotal?: number | null;
  imagesMissingAlt?: number | null;
  statusCode?: number | null;
  responseTimeMs?: number | null;
  crawlDepth?: number | null;
  isIndexable?: boolean | null;
}

/** One `audit_issues` row. */
export interface FixPackIssue {
  pageUrl: string;
  issueType: string;
  detailsJson?: string | null;
}

/** The loaded audit run a fix pack is built from. */
export interface FixPackRunRef {
  runId: string;
  issues: readonly FixPackIssue[];
  pages: readonly FixPackPage[];
  /** ISO timestamp; defaults to now so tests can pin a deterministic pack. */
  generatedAt?: string;
}

/** One concrete change to make on one page. */
export interface FixPackFix {
  pageUrl: string;
  issueType: AuditIssueType;
  priority: 1 | 2 | 3;
  severity: IssueSeverity;
  instruction: string;
  suggestedValue: string;
}

export interface FixPack {
  runId: string;
  generatedAt: string;
  /** Ordered most important first; every fix carries its exact suggested value. */
  fixes: FixPackFix[];
}

const detailsSchema = z.record(z.string(), z.unknown());

function parseDetails(
  detailsJson: string | null | undefined,
): Record<string, unknown> | null {
  if (!detailsJson) return null;
  try {
    const parsed = detailsSchema.safeParse(JSON.parse(detailsJson));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function pageData(
  page: FixPackPage | undefined,
  pageUrl: string,
  details: Record<string, unknown> | null,
): FixPageData {
  return {
    url: page?.url ?? pageUrl,
    title: page?.title,
    metaDescription: page?.metaDescription,
    h1Count: page?.h1Count ?? undefined,
    wordCount: page?.wordCount ?? undefined,
    imagesTotal: page?.imagesTotal ?? undefined,
    imagesMissingAlt: page?.imagesMissingAlt ?? undefined,
    statusCode: page?.statusCode,
    responseTimeMs: page?.responseTimeMs,
    crawlDepth: page?.crawlDepth,
    isIndexable: page?.isIndexable ?? undefined,
    details,
  };
}

/**
 * Builds the fix pack for one audit run: ranks issue types across the whole
 * run with `rankFixRecommendations`, then expands each ranked type into its
 * per-page fixes (page URL order for a deterministic list). Unknown issue
 * types are dropped by the ranking.
 */
export function buildFixPack(runRef: FixPackRunRef): FixPack {
  const pagesByUrl = new Map(runRef.pages.map((page) => [page.url, page]));
  const counts = new Map<string, number>();
  for (const issue of runRef.issues) {
    counts.set(issue.issueType, (counts.get(issue.issueType) ?? 0) + 1);
  }
  const ranked = rankFixRecommendations(
    Array.from(counts, ([issueType, count]) => ({ issueType, count })),
  );

  const fixes: FixPackFix[] = [];
  for (const group of ranked) {
    const groupIssues = sort(
      runRef.issues.filter((issue) => issue.issueType === group.issueType),
      (a, b) => a.pageUrl.localeCompare(b.pageUrl),
    );
    for (const issue of groupIssues) {
      const details = parseDetails(issue.detailsJson);
      const suggestion = suggestFixValue(
        issue.issueType,
        pageData(pagesByUrl.get(issue.pageUrl), issue.pageUrl, details),
      );
      if (!suggestion) continue;
      fixes.push({
        pageUrl: issue.pageUrl,
        issueType: suggestion.issueType,
        priority: suggestion.priority,
        severity: group.severity,
        instruction: suggestion.instruction,
        suggestedValue: suggestion.suggestedValue,
      });
    }
  }

  return {
    runId: runRef.runId,
    generatedAt: runRef.generatedAt ?? new Date().toISOString(),
    fixes,
  };
}

interface FixGroup {
  issueType: AuditIssueType;
  priority: 1 | 2 | 3;
  severity: IssueSeverity;
  instruction: string;
  fixes: FixPackFix[];
}

function groupFixes(fixes: readonly FixPackFix[]): FixGroup[] {
  const groups = new Map<string, FixGroup>();
  for (const fix of fixes) {
    const group = groups.get(fix.issueType);
    if (group) {
      group.fixes.push(fix);
      continue;
    }
    groups.set(fix.issueType, {
      issueType: fix.issueType,
      priority: fix.priority,
      severity: fix.severity,
      instruction: fix.instruction,
      fixes: [fix],
    });
  }
  return Array.from(groups.values());
}

function sectionTitle(issueType: string): string {
  const descriptor = getIssueDescriptor(issueType);
  return descriptor ? `${descriptor.title} (${issueType})` : issueType;
}

function inlineCode(value: string): string {
  return value.includes("`") ? `\`\` ${value} \`\`` : `\`${value}\``;
}

/** Markdown report whose sections follow the "Top fixes first" order. */
export function renderFixPackMarkdown(pack: FixPack): string {
  const lines = [`# Fix pack: audit ${pack.runId}`, ""];
  lines.push(`Generated ${pack.generatedAt}.`, "", "## Top fixes first", "");
  if (pack.fixes.length === 0) {
    lines.push("No fixable issues were found in this audit.", "");
    return lines.join("\n");
  }
  lines.push(
    "Apply the fixes in this order: the most important fix comes first (severity × affected pages).",
    "",
  );
  const groups = groupFixes(pack.fixes);
  groups.forEach((group, index) => {
    const pages = group.fixes.length === 1 ? "page" : "pages";
    lines.push(
      `### ${index + 1}. ${sectionTitle(group.issueType)} — priority ${group.priority}, ${group.severity}, ${group.fixes.length} ${pages}`,
      "",
      `**What to change:** ${group.instruction}`,
      "",
    );
    for (const fix of group.fixes) {
      lines.push(`- ${fix.pageUrl}`);
      lines.push(`  - Suggested value: ${inlineCode(fix.suggestedValue)}`);
    }
    lines.push("");
  });
  return lines.join("\n");
}

/** Machine-readable export of the same ordered fix pack. */
export function renderFixPackJson(pack: FixPack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}
