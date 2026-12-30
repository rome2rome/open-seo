import { describe, expect, it } from "vitest";
import {
  buildFixPack,
  renderFixPackJson,
  renderFixPackMarkdown,
  type FixPackRunRef,
} from "./fixPacks";

const HOME = "https://site.test/";
const PRICING = "https://site.test/pricing";
const OLD_POST = "https://site.test/blog/old";

// One audit run with priority 1, 2 and 3 issues, plus one unknown issue type
// that has no recommendation and must be skipped rather than crash.
function fixtureRun(overrides: Partial<FixPackRunRef> = {}): FixPackRunRef {
  return {
    runId: "audit-1",
    generatedAt: "2026-12-30T12:00:00.000Z",
    pages: [
      {
        url: HOME,
        title:
          "The complete guide to pricing plans for every small business owner out there",
        metaDescription: "Short",
        h1Count: 1,
        wordCount: 600,
        statusCode: 200,
        responseTimeMs: 400,
        crawlDepth: 0,
      },
      {
        url: PRICING,
        title: "Pricing",
        metaDescription: "",
        h1Count: 1,
        wordCount: 200,
        statusCode: 200,
        responseTimeMs: 3800,
        crawlDepth: 1,
      },
      {
        url: OLD_POST,
        title: "",
        metaDescription: "",
        h1Count: 0,
        wordCount: 120,
        statusCode: 500,
        responseTimeMs: 500,
        crawlDepth: 2,
      },
    ],
    issues: [
      {
        pageUrl: PRICING,
        issueType: "missing-title",
        detailsJson: JSON.stringify({ length: 0, max: 60 }),
      },
      {
        pageUrl: OLD_POST,
        issueType: "missing-title",
        detailsJson: JSON.stringify({ length: 0, max: 60 }),
      },
      {
        pageUrl: OLD_POST,
        issueType: "server-error",
        detailsJson: JSON.stringify({ statusCode: 500 }),
      },
      {
        pageUrl: PRICING,
        issueType: "missing-meta-description",
        detailsJson: null,
      },
      {
        pageUrl: HOME,
        issueType: "title-too-long",
        detailsJson: JSON.stringify({ length: 70, max: 60 }),
      },
      {
        pageUrl: HOME,
        issueType: "totally-made-up-issue",
        detailsJson: null,
      },
    ],
    ...overrides,
  };
}

describe("buildFixPack", () => {
  it("orders fixes most important first and skips unknown issue types", () => {
    const pack = buildFixPack(fixtureRun());

    expect(pack.runId).toBe("audit-1");
    expect(pack.generatedAt).toBe("2026-12-30T12:00:00.000Z");
    expect(
      pack.fixes.map((fix) => [fix.issueType, fix.pageUrl, fix.priority]),
    ).toEqual([
      ["missing-title", OLD_POST, 1],
      ["missing-title", PRICING, 1],
      ["server-error", OLD_POST, 1],
      ["missing-meta-description", PRICING, 2],
      ["title-too-long", HOME, 3],
    ]);
  });

  it("builds the exact suggested value per page from the fix templates", () => {
    const fixes = buildFixPack(fixtureRun()).fixes;
    const byIssue = (issueType: string, pageUrl?: string) =>
      fixes.find(
        (fix) =>
          fix.issueType === issueType &&
          (pageUrl === undefined || fix.pageUrl === pageUrl),
      );

    expect(byIssue("missing-title", OLD_POST)).toMatchObject({
      pageUrl: OLD_POST,
      issueType: "missing-title",
      priority: 1,
      severity: "critical",
      suggestedValue: "Old | site.test",
    });
    expect(byIssue("missing-title", PRICING)?.suggestedValue).toBe(
      "Pricing | site.test",
    );
    expect(byIssue("missing-title", OLD_POST)?.instruction).toContain(
      "<title>",
    );
    expect(byIssue("server-error")?.suggestedValue).toBe(
      "https://site.test/blog",
    );
    expect(byIssue("missing-meta-description")?.suggestedValue).toContain(
      "Pricing",
    );
    expect(
      byIssue("title-too-long")?.suggestedValue.length,
    ).toBeLessThanOrEqual(60);
  });

  it("degrades an issue without a crawled page row to its URL alone", () => {
    const pack = buildFixPack({
      runId: "audit-2",
      pages: [],
      issues: [
        { pageUrl: "https://site.test/other", issueType: "noindex-page" },
      ],
    });

    expect(pack.fixes).toEqual([
      expect.objectContaining({
        pageUrl: "https://site.test/other",
        issueType: "noindex-page",
        suggestedValue: "index, follow",
      }),
    ]);
  });

  it("returns an empty pack when no issue has a recommendation", () => {
    const pack = buildFixPack({
      runId: "audit-3",
      pages: [],
      issues: [{ pageUrl: HOME, issueType: "totally-made-up-issue" }],
    });

    expect(pack.fixes).toEqual([]);
  });
});

describe("renderFixPackMarkdown", () => {
  it("lists top fixes first with page URLs and suggested values", () => {
    const markdown = renderFixPackMarkdown(buildFixPack(fixtureRun()));

    expect(markdown).toContain("Top fixes first");
    const missingTitle = markdown.indexOf("Missing title tag");
    const serverError = markdown.indexOf("Server error (5xx)");
    const missingMeta = markdown.indexOf("Missing meta description");
    const titleTooLong = markdown.indexOf("Title too long");
    expect(missingTitle).toBeGreaterThan(-1);
    expect(missingTitle).toBeLessThan(serverError);
    expect(serverError).toBeLessThan(missingMeta);
    expect(missingMeta).toBeLessThan(titleTooLong);

    // The top fix comes before the next section, with its URL and value.
    expect(markdown).toContain(OLD_POST);
    expect(markdown).toContain("Old | site.test");
    expect(markdown.indexOf(OLD_POST)).toBeLessThan(serverError);
    expect(markdown.indexOf("Old | site.test")).toBeLessThan(serverError);
    expect(markdown).toContain("Pricing | site.test");
    expect(markdown).toContain("https://site.test/blog");
    expect(markdown).not.toContain("totally-made-up-issue");
  });

  it("renders a readable note when there are no fixes", () => {
    const markdown = renderFixPackMarkdown(
      buildFixPack({ runId: "audit-4", pages: [], issues: [] }),
    );

    expect(markdown).toContain("Top fixes first");
    expect(markdown).toContain("No fixable issues");
  });
});

describe("renderFixPackJson", () => {
  it("serializes the pack as JSON", () => {
    const pack = buildFixPack(fixtureRun());

    expect(JSON.parse(renderFixPackJson(pack))).toEqual(pack);
  });
});
