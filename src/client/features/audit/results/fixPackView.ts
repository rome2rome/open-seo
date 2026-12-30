import { getIssueDescriptor, type IssueSeverity } from "@/shared/audit-issues";

/** One ranked fix as the fix pack returns it, ordered top-first. */
export interface FixPackViewFix {
  pageUrl: string;
  issueType: string;
  priority: 1 | 2 | 3;
  severity: IssueSeverity;
  instruction: string;
  suggestedValue: string;
}

export interface RecommendedFixGroup {
  issueType: string;
  title: string;
  priority: 1 | 2 | 3;
  severity: IssueSeverity;
  instruction: string;
  fixes: FixPackViewFix[];
}

/** Badge wording for each priority, from "most important fix first". */
export const PRIORITY_LABEL: Record<1 | 2 | 3, string> = {
  1: "Fix first",
  2: "Next",
  3: "When convenient",
};

/**
 * Consecutive-ranked fixes into one section per issue type, keeping the
 * order the fix pack ranked them in. Unknown issue types fall back to their
 * raw slug as the title.
 */
export function groupRecommendedFixes(
  fixes: readonly FixPackViewFix[],
): RecommendedFixGroup[] {
  const groups = new Map<string, RecommendedFixGroup>();
  for (const fix of fixes) {
    const existing = groups.get(fix.issueType);
    if (existing) {
      existing.fixes.push(fix);
      continue;
    }
    groups.set(fix.issueType, {
      issueType: fix.issueType,
      title: getIssueDescriptor(fix.issueType)?.title ?? fix.issueType,
      priority: fix.priority,
      severity: fix.severity,
      instruction: fix.instruction,
      fixes: [fix],
    });
  }
  return [...groups.values()];
}
