import { describe, expect, it } from "vitest";
import { groupRecommendedFixes, type FixPackViewFix } from "./fixPackView";

function fix(overrides: Partial<FixPackViewFix>): FixPackViewFix {
  return {
    pageUrl: "https://example.com/a",
    issueType: "missing-title",
    priority: 1,
    severity: "critical",
    instruction: "Add a title.",
    suggestedValue: "Page title",
    ...overrides,
  };
}

describe("groupRecommendedFixes", () => {
  it("keeps the ranked order and groups fixes of the same issue type", () => {
    const groups = groupRecommendedFixes([
      fix({ issueType: "server-error", pageUrl: "https://example.com/1" }),
      fix({
        issueType: "missing-title",
        pageUrl: "https://example.com/b",
        priority: 1,
      }),
      fix({
        issueType: "missing-title",
        pageUrl: "https://example.com/a",
        priority: 1,
      }),
      fix({
        issueType: "title-too-long",
        priority: 3,
        severity: "info",
      }),
    ]);

    expect(groups.map((group) => group.issueType)).toEqual([
      "server-error",
      "missing-title",
      "title-too-long",
    ]);
    expect(groups[1].fixes.map((item) => item.pageUrl)).toEqual([
      "https://example.com/b",
      "https://example.com/a",
    ]);
    expect(groups[1].priority).toBe(1);
    expect(groups[1].instruction).toBe("Add a title.");
  });

  it("uses the issue descriptor title and falls back to the slug", () => {
    const groups = groupRecommendedFixes([
      fix({ issueType: "missing-title" }),
      fix({ issueType: "some-future-issue" }),
    ]);

    expect(groups[0].title).toBe("Missing title tag");
    expect(groups[1].title).toBe("some-future-issue");
  });

  it("returns an empty list for an audit with no fixes", () => {
    expect(groupRecommendedFixes([])).toEqual([]);
  });
});
