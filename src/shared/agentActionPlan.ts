/**
 * Structured SEO action plan shared by the agent (server) and the chat UI
 * (client).
 *
 * The agent's `audit_top_fixes` tool already returns its ranked fixes as a
 * trailing JSON line (auditId, total, fixes — most important fix first). When
 * a turn gathered those fixes, the answer path appends one machine-readable
 * plan block: an HTML comment carrying the same ordered fixes with the plain
 * reason each matters and how to check it worked. The chat renders the block
 * as an ordered plan card and strips it from the prose, mirroring how the
 * report format puts the verdict and ordered plan first (see
 * `src/server/mcp/report-format.md`).
 *
 * Pure module: no DB, no network, no `@/` alias (imported by client and
 * shared-file type checks alike).
 */
import { z } from "zod";
import { getIssueDescriptor, type IssueSeverity } from "./audit-issues";

const prioritySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const severitySchema = z.enum(["critical", "warning", "info"]);

export const actionPlanFixSchema = z.object({
  /** 1-based position in the plan; 1 is the most important fix. */
  rank: z.number().int().positive(),
  pageUrl: z.string().min(1),
  issueType: z.string().min(1),
  /** Plain-language issue name, from the audit issue registry. */
  issue: z.string().min(1),
  instruction: z.string(),
  suggestedValue: z.string(),
  priority: prioritySchema,
  severity: severitySchema,
  whyItMatters: z.string().min(1),
  howToVerify: z.string().min(1),
});

export const actionPlanSchema = z.object({
  auditId: z.string().min(1),
  total: z.number().int().nonnegative(),
  fixes: z.array(actionPlanFixSchema),
});

export type ActionPlanFix = z.infer<typeof actionPlanFixSchema>;
export type ActionPlan = z.infer<typeof actionPlanSchema>;

/** The one fix shape `buildActionPlan` needs (matches `FixPackFix`). */
export interface ActionPlanFixSource {
  pageUrl: string;
  issueType: string;
  priority: 1 | 2 | 3;
  severity: IssueSeverity;
  instruction: string;
  suggestedValue: string;
}

export interface ActionPlanSource {
  auditId: string;
  total: number;
  fixes: readonly ActionPlanFixSource[];
}

/** The structured summary `audit_top_fixes` appends as its last text line. */
export const topFixesSummarySchema = z.object({
  auditId: z.string().min(1),
  total: z.number().int().nonnegative(),
  fixes: z.array(
    z.object({
      pageUrl: z.string().min(1),
      issueType: z.string().min(1),
      priority: prioritySchema,
      severity: severitySchema,
      instruction: z.string(),
      suggestedValue: z.string(),
    }),
  ),
});

export type TopFixesSummary = z.infer<typeof topFixesSummarySchema>;

const VERIFY_STEPS: Record<string, string> = {
  "missing-title":
    "Open the page source and check the <title> tag shows the suggested value, then re-run the audit and confirm this issue is gone.",
  "missing-meta-description":
    "Open the page source and check the meta description shows the suggested value, then re-run the audit and confirm this issue is gone.",
  "missing-h1":
    "Open the page and check it has one H1 with the suggested heading, then re-run the audit and confirm this issue is gone.",
  "duplicate-title":
    "Open both pages and check each title is unique, then re-run the audit and confirm this issue is gone.",
  "server-error":
    "Open the page in a browser and confirm it loads without an error, then re-run the audit and confirm this issue is gone.",
  "broken-page":
    "Open the page and confirm it loads, or that the redirect or removal works, then re-run the audit and confirm this issue is gone.",
  "broken-internal-link":
    "Open the page, click the link, and confirm it reaches a live page, then re-run the audit and confirm this issue is gone.",
  "images-missing-alt":
    "Open the page source and check the images have descriptive alt text, then re-run the audit and confirm this issue is gone.",
  "thin-content":
    "Open the page and confirm the added content is live, then re-run the audit and confirm this issue is gone.",
  "slow-response":
    "Load the page and check the response time improved, then re-run the audit and confirm this issue is gone.",
};

function howToVerify(issueType: string, issue: string): string {
  return (
    VERIFY_STEPS[issueType] ??
    `Re-run the site audit and confirm "${issue}" no longer appears on this page.`
  );
}

/**
 * Turns ranked fix-pack fixes into the ordered action plan, most important
 * fix first (the caller keeps `buildFixPack`'s order). Unknown issue types
 * still get a plain issue name and reason instead of throwing.
 */
export function buildActionPlan(source: ActionPlanSource): ActionPlan {
  return {
    auditId: source.auditId,
    total: source.total,
    fixes: source.fixes.map((fix, index) => {
      const descriptor = getIssueDescriptor(fix.issueType);
      const issue = descriptor?.title ?? fix.issueType;
      return {
        rank: index + 1,
        pageUrl: fix.pageUrl,
        issueType: fix.issueType,
        issue,
        instruction: fix.instruction,
        suggestedValue: fix.suggestedValue,
        priority: fix.priority,
        severity: fix.severity,
        whyItMatters:
          descriptor?.explanation ??
          "The site audit flagged this page for this issue.",
        howToVerify: howToVerify(fix.issueType, issue),
      };
    }),
  };
}

/** Reads the trailing structured summary out of an `audit_top_fixes` result. */
export function parseTopFixesOutput(text: string): TopFixesSummary | null {
  const line = text.trimEnd().split("\n").at(-1)?.trim();
  if (!line) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  const result = topFixesSummarySchema.safeParse(parsed);
  return result.success ? result.data : null;
}

const ACTION_PLAN_PREFIX = "<!-- action-plan: ";
const ACTION_PLAN_SUFFIX = " -->";

/**
 * One line so markdown treats it as an HTML block (skipped by the chat
 * renderer even before the client strips it) and JSON stays parseable.
 */
export function renderActionPlanBlock(plan: ActionPlan): string {
  const json = JSON.stringify(plan)
    .replaceAll("-->", "--\\u003e")
    .replaceAll("<!--", "\\u003c!--");
  return `${ACTION_PLAN_PREFIX}${json}${ACTION_PLAN_SUFFIX}`;
}

/**
 * Splits a chat answer into its prose and its machine-readable plan, removing
 * the plan block from the prose. Answers without a valid block return
 * unchanged.
 */
export function parseActionPlan(answer: string): {
  prose: string;
  plan: ActionPlan | null;
} {
  let plan: ActionPlan | null = null;
  const kept: string[] = [];
  for (const line of answer.split("\n")) {
    if (
      !plan &&
      line.startsWith(ACTION_PLAN_PREFIX) &&
      line.endsWith(ACTION_PLAN_SUFFIX)
    ) {
      const json = line.slice(
        ACTION_PLAN_PREFIX.length,
        line.length - ACTION_PLAN_SUFFIX.length,
      );
      try {
        const parsed: unknown = JSON.parse(json);
        const result = actionPlanSchema.safeParse(parsed);
        if (result.success) {
          plan = result.data;
          continue;
        }
      } catch {
        // A malformed block stays in the prose instead of being dropped.
      }
    }
    kept.push(line);
  }
  if (!plan) return { prose: answer, plan: null };
  return { prose: kept.join("\n").trimEnd(), plan };
}
