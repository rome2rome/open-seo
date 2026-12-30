/**
 * OTTO-style fix recommendations over the audit's real issue types.
 *
 * Grounded in the SearchAtlas feature map (`docs/searchatlas/feature-map.md`):
 * - OTTO SEO is "an autonomous technical/on-page SEO engine" that "scans your
 *   site and deploys fixes in real time" (§OTTO SEO); it covers technical
 *   fixes and on-page improvements (`pages/otto-seo.md`: "technical fixes,
 *   on-page improvements, and content").
 * - The fix list puts "the most important fix first" (§NEXT,
 *   `pages/next.md`), so `rankFixRecommendations` orders by severity × impact.
 * - Case study (`pages/case-study-rehab-facility.md`): OTTO found broken
 *   links, slow loading times and navigation issues and pushed the fixes in
 *   the same pass.
 *
 * The repo's audit pages (`audit_pages`) carry no GSC traffic/importance
 * column, so impact defaults to the count of affected pages; callers that do
 * have traffic (e.g. GSC clicks for the affected URLs) pass it as `impact`.
 *
 * Issue types and severities come from `@/shared/audit-issues`, the single
 * registry the audit engine and UI both read. Pure module: no DB, no network.
 * Suggested-value builders live in `fixRecommendationTemplates.ts` to keep
 * both files under the repo's 400-line limit.
 */
import { sort } from "remeda";
import {
  AUDIT_ISSUE_TYPES,
  ISSUE_SEVERITY_ORDER,
  type AuditIssueType,
  type IssueSeverity,
} from "@/shared/audit-issues";
import {
  altTextFix,
  canonicalConflictFix,
  canonicalUrlFix,
  crawlCreditsFix,
  crawlPageLimitFix,
  crawlRateLimitFix,
  crawlTimeLimitFix,
  crawlerAllowlistFix,
  deepPageFix,
  h1Fix,
  headingOrderFix,
  indexDirectiveFix,
  metaDescriptionFix,
  multipleH1Fix,
  orphanLinkFix,
  outgoingLinksFix,
  parentRedirectFix,
  rateLimitFix,
  redirectChainFix,
  renderJavaScriptFix,
  replacementLinkFix,
  selfCanonicalFix,
  shortenTitleFix,
  slowResponseFix,
  thinContentFix,
  titleFix,
  trimMetaDescriptionFix,
  uniqueMetaDescriptionFix,
  uniqueTitleFix,
  type FixPageData,
} from "./fixRecommendationTemplates";

export type { FixPageData } from "./fixRecommendationTemplates";

export interface FixRecommendation {
  /** 1 = fix first, 2 = next, 3 = when convenient. */
  priority: 1 | 2 | 3;
  /** What to change, one sentence. */
  instruction: string;
  /** Exact suggested value to apply on the page, built from page data. */
  fixTemplate: (page: FixPageData) => string;
}

/** One entry per real audit issue type; typed so a new issue type fails tsc. */
export const FIX_RECOMMENDATIONS: Record<AuditIssueType, FixRecommendation> = {
  "blocked-page": {
    priority: 2,
    instruction:
      'Allowlist the "OpenSEO-Audit" crawler in WAF/bot protection (or use Crawler access on Shopify), then re-run the audit.',
    fixTemplate: crawlerAllowlistFix,
  },
  "javascript-rendering-suspected": {
    priority: 2,
    instruction:
      "Serve important content and navigation in the initial HTML (SSR or prerender), or re-run the audit with Render JavaScript on.",
    fixTemplate: renderJavaScriptFix,
  },
  "rate-limited-page": {
    priority: 3,
    instruction:
      'Raise the rate limit for the "OpenSEO-Audit" user agent, or re-run the audit with fewer pages.',
    fixTemplate: rateLimitFix,
  },
  "crawl-rate-limited": {
    priority: 3,
    instruction:
      'Re-run the audit after the site\'s rate limit resets, or allowlist the "OpenSEO-Audit" crawler.',
    fixTemplate: crawlRateLimitFix,
  },
  "crawl-time-limit": {
    priority: 3,
    instruction:
      "Re-run the audit with a lower page limit, or without Render JavaScript.",
    fixTemplate: crawlTimeLimitFix,
  },
  "crawl-credits-exhausted": {
    priority: 3,
    instruction:
      "Re-run the audit with Render JavaScript off so pages do not need the advanced renderer.",
    fixTemplate: crawlCreditsFix,
  },
  "crawl-page-limit": {
    priority: 3,
    instruction:
      "Re-run the audit with a higher page limit, or exclude sections that do not need auditing.",
    fixTemplate: crawlPageLimitFix,
  },
  "server-error": {
    priority: 1,
    instruction:
      "Fix the underlying server error for this URL; if the page is gone, return 404/410 or redirect it to the closest live page.",
    fixTemplate: parentRedirectFix,
  },
  "broken-internal-link": {
    priority: 1,
    instruction:
      "Point internal links at the correct live URL (prefer the final URL over a redirect), and remove or 301-redirect the broken target.",
    fixTemplate: replacementLinkFix,
  },
  "missing-title": {
    priority: 1,
    instruction:
      "Add a unique <title> of 50–60 characters that states the page's primary topic.",
    fixTemplate: titleFix,
  },
  "broken-page": {
    priority: 2,
    instruction:
      "Restore the page if it should exist; otherwise remove it from the sitemap and internal links and 301-redirect it to the closest live page.",
    fixTemplate: parentRedirectFix,
  },
  "duplicate-title": {
    priority: 2,
    instruction:
      "Write a unique title per page; include the distinguishing attribute (name, category, location).",
    fixTemplate: uniqueTitleFix,
  },
  "duplicate-meta-description": {
    priority: 2,
    instruction:
      "Write a unique meta description per page, or remove the duplicate and let search engines build a snippet.",
    fixTemplate: uniqueMetaDescriptionFix,
  },
  "duplicate-content": {
    priority: 2,
    instruction:
      "Pick one canonical URL, add rel=canonical from the others, and 301-redirect the duplicate URLs.",
    fixTemplate: canonicalUrlFix,
  },
  "missing-meta-description": {
    priority: 2,
    instruction:
      "Add a meta description of roughly 70–160 characters that summarizes the page and gives a reason to click.",
    fixTemplate: metaDescriptionFix,
  },
  "missing-h1": {
    priority: 2,
    instruction:
      "Add a single H1 that states the page's main topic, consistent with the title tag.",
    fixTemplate: h1Fix,
  },
  "multiple-h1": {
    priority: 2,
    instruction:
      "Keep one H1 for the main heading and demote the rest to H2/H3.",
    fixTemplate: multipleH1Fix,
  },
  "redirect-chain": {
    priority: 2,
    instruction:
      "Point links directly at the final destination so at most one redirect remains.",
    fixTemplate: redirectChainFix,
  },
  "redirect-loop": {
    priority: 2,
    instruction:
      "Trace the redirect rules and break the cycle so the chain ends at a real 200 page.",
    fixTemplate: parentRedirectFix,
  },
  "canonical-conflict": {
    priority: 2,
    instruction:
      "Declare one canonical URL in exactly one place (HTML head is most common) and remove or align the other.",
    fixTemplate: canonicalConflictFix,
  },
  "thin-content": {
    priority: 2,
    instruction:
      "Expand the page with genuinely useful content, or noindex and consolidate it into a stronger page.",
    fixTemplate: thinContentFix,
  },
  "images-missing-alt": {
    priority: 2,
    instruction:
      'Add descriptive alt text to meaningful images; use alt="" only for decorative ones.',
    fixTemplate: altTextFix,
  },
  "orphan-page": {
    priority: 2,
    instruction:
      "Link to this page from relevant pages (navigation, hubs, related content), or remove it from the sitemap if it should not be indexed.",
    fixTemplate: orphanLinkFix,
  },
  "no-outgoing-links": {
    priority: 2,
    instruction:
      "Add links to related pages, the parent category, or the homepage.",
    fixTemplate: outgoingLinksFix,
  },
  "title-too-long": {
    priority: 3,
    instruction:
      "Shorten the title to roughly 50–60 characters, front-loading the most important words.",
    fixTemplate: shortenTitleFix,
  },
  "title-too-short": {
    priority: 3,
    instruction:
      "Expand the title into a descriptive phrase of roughly 30–60 characters that states what the page offers.",
    fixTemplate: titleFix,
  },
  "meta-description-too-long": {
    priority: 3,
    instruction:
      "Trim the description to roughly 70–160 characters while keeping the core message and call to action.",
    fixTemplate: trimMetaDescriptionFix,
  },
  "meta-description-too-short": {
    priority: 3,
    instruction:
      "Expand the description to roughly 70–160 characters that summarize the page and give a reason to click.",
    fixTemplate: metaDescriptionFix,
  },
  "heading-order-skip": {
    priority: 3,
    instruction:
      "Adjust heading levels so they descend one step at a time (H1 → H2 → H3).",
    fixTemplate: headingOrderFix,
  },
  "slow-response": {
    priority: 3,
    instruction:
      "Investigate server/database time and caching for this route; serve cached or statically generated HTML.",
    fixTemplate: slowResponseFix,
  },
  "noindex-page": {
    priority: 3,
    instruction:
      "Remove the noindex directive if this page should rank; otherwise no action is needed.",
    fixTemplate: indexDirectiveFix,
  },
  "canonicalized-page": {
    priority: 3,
    instruction:
      "If this page should rank on its own, set its canonical to itself; otherwise no action is needed.",
    fixTemplate: selfCanonicalFix,
  },
  "deep-page": {
    priority: 3,
    instruction:
      "Add links from higher-level pages (hubs, category pages, navigation) to flatten the path to this page.",
    fixTemplate: deepPageFix,
  },
};

/** Unknown issue types return null instead of throwing. */
export function getFixRecommendation(
  issueType: string,
): FixRecommendation | null {
  if (!Object.hasOwn(FIX_RECOMMENDATIONS, issueType)) return null;
  return FIX_RECOMMENDATIONS[issueType as AuditIssueType] ?? null;
}

export interface SuggestedFix {
  issueType: AuditIssueType;
  priority: 1 | 2 | 3;
  instruction: string;
  /** Exact value to apply; empty string only if a template fails on bad data. */
  suggestedValue: string;
}

/** One issue on one page → its recommendation and exact suggested value. */
export function suggestFixValue(
  issueType: string,
  page: FixPageData,
): SuggestedFix | null {
  const recommendation = getFixRecommendation(issueType);
  if (!recommendation) return null;
  let suggestedValue = "";
  try {
    suggestedValue = recommendation.fixTemplate(page);
  } catch {
    suggestedValue = "";
  }
  return {
    issueType: issueType as AuditIssueType,
    priority: recommendation.priority,
    instruction: recommendation.instruction,
    suggestedValue,
  };
}

/** Severity weight in the OTTO "most important fix first" score. */
const SEVERITY_IMPACT: Record<IssueSeverity, number> = {
  critical: 3,
  warning: 2,
  info: 1,
};

export interface RankableIssue {
  issueType: string;
  /** Affected pages, as counted by `getAuditIssueGroups`. */
  count: number;
  /**
   * Optional traffic/importance total for the affected pages (e.g. GSC
   * clicks). Defaults to `count`, because audit_pages has no traffic column.
   */
  impact?: number;
}

export interface RankedFixRecommendation {
  issueType: AuditIssueType;
  priority: 1 | 2 | 3;
  instruction: string;
  severity: IssueSeverity;
  /** Affected pages. */
  count: number;
  /** Impact used in the score: traffic when supplied, otherwise count. */
  impact: number;
  /** severity weight × impact. */
  score: number;
}

/**
 * Orders issues "most important fix first": severity × impact, ties broken by
 * severity, then priority, then issue type for a deterministic list. Unknown
 * issue types are skipped, never thrown on.
 */
export function rankFixRecommendations(
  issues: readonly RankableIssue[],
): RankedFixRecommendation[] {
  const totals = new Map<string, { count: number; impact: number }>();
  for (const issue of issues) {
    if (!getFixRecommendation(issue.issueType)) continue;
    const count =
      Number.isFinite(issue.count) && issue.count > 0 ? issue.count : 0;
    const impact =
      issue.impact !== undefined && Number.isFinite(issue.impact)
        ? issue.impact
        : count;
    const existing = totals.get(issue.issueType);
    if (existing) {
      existing.count += count;
      existing.impact += impact;
    } else {
      totals.set(issue.issueType, { count, impact });
    }
  }

  const ranked: RankedFixRecommendation[] = [];
  for (const [issueType, { count, impact }] of totals) {
    const type = issueType as AuditIssueType;
    const recommendation = FIX_RECOMMENDATIONS[type];
    const severity = AUDIT_ISSUE_TYPES[type].severity;
    ranked.push({
      issueType: type,
      priority: recommendation.priority,
      instruction: recommendation.instruction,
      severity,
      count,
      impact,
      score: SEVERITY_IMPACT[severity] * impact,
    });
  }

  return sort(
    ranked,
    (a, b) =>
      b.score - a.score ||
      ISSUE_SEVERITY_ORDER[a.severity] - ISSUE_SEVERITY_ORDER[b.severity] ||
      a.priority - b.priority ||
      a.issueType.localeCompare(b.issueType),
  );
}
