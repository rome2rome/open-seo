import { describe, expect, it } from "vitest";
import type {
  ContentBriefResult,
  ContentBriefSkeleton,
} from "@/server/features/content/briefs";
import type { CoverageReport } from "@/server/features/content/coverage";
import {
  articleFilename,
  briefForArticle,
  buildBriefView,
  coverageRows,
  coverageTone,
} from "./briefView";

function skeleton(
  overrides: Partial<ContentBriefSkeleton> = {},
): ContentBriefSkeleton {
  return {
    keyword: "kids clothing online",
    locale: "en-US",
    h1: "Kids Clothing Online",
    h2Candidates: [
      {
        text: "Kids Clothing",
        frequency: 4,
        derivedFrom: ["Kids Clothing | Shop", "Kids Clothing — Guide"],
      },
      {
        text: "Boys Shoes",
        frequency: 2,
        derivedFrom: ["Boys Shoes", "Shoes"],
      },
    ],
    entities: [
      { name: "free shipping", frequency: 5 },
      { name: "cotton", frequency: 1 },
    ],
    targetWordCount: 1200,
    targetWordCountBasis: "default",
    competingHeadings: ["Kids Clothing | Shop"],
    resultsAnalyzed: 8,
    warnings: [],
    ...overrides,
  };
}

function enriched(): ContentBriefResult {
  return {
    status: "enriched",
    brief: {
      h1: "Kids Clothing Online: What to Buy",
      h2: ["How to choose kids clothing", "Boys shoes", "Returns"],
      entities: ["free shipping", "organic cotton"],
      targetWordCount: 1850,
      competingHeadings: ["Kids Clothing | Shop"],
    },
    skeleton: skeleton(),
  };
}

function unavailable(
  reason: "needs_openrouter_key" | "llm_unavailable" = "needs_openrouter_key",
): ContentBriefResult {
  return {
    status: "unavailable",
    reason,
    message:
      "LLM brief enrichment is disabled because OPENROUTER_API_KEY is not set.",
    skeleton: skeleton(),
  };
}

function report(overrides: Partial<CoverageReport> = {}): CoverageReport {
  return {
    overallScore: 69,
    h2Coverage: {
      matched: ["Boys shoes"],
      missing: ["How to choose kids clothing", "Returns"],
      score: 33,
    },
    entityCoverage: {
      matched: ["free shipping", "organic cotton"],
      missing: [],
      score: 100,
    },
    wordCount: { actual: 1100, target: 1200, status: "short", score: 92 },
    summary: "Covered 1/3 H2 headings and 2/2 entities.",
    ...overrides,
  };
}

describe("buildBriefView", () => {
  it("uses the enriched brief's outline, length and no notice", () => {
    const view = buildBriefView(enriched());

    expect(view.h1).toBe("Kids Clothing Online: What to Buy");
    expect(view.h2.map((item) => item.text)).toEqual([
      "How to choose kids clothing",
      "Boys shoes",
      "Returns",
    ]);
    expect(view.h2.every((item) => item.detail === null)).toBe(true);
    expect(view.entities.map((item) => item.text)).toEqual([
      "free shipping",
      "organic cotton",
    ]);
    expect(view.targetWordCount).toBe(1850);
    expect(view.enriched).toBe(true);
    expect(view.notice).toBeNull();
    expect(view.resultsAnalyzed).toBe(8);
  });

  it("renders the SERP skeleton with evidence counts and an info notice without a key", () => {
    const view = buildBriefView(unavailable());

    expect(view.h1).toBe("Kids Clothing Online");
    expect(view.h2).toEqual([
      { text: "Kids Clothing", detail: "In 4 competing headings" },
      { text: "Boys Shoes", detail: "In 2 competing headings" },
    ]);
    expect(view.entities).toEqual([
      { text: "free shipping", detail: "Mentioned in 5 snippets" },
      { text: "cotton", detail: "Mentioned in 1 snippet" },
    ]);
    expect(view.targetWordCount).toBe(1200);
    expect(view.targetWordCountNote).toBe(
      "Default target — competitor word counts were unavailable",
    );
    expect(view.enriched).toBe(false);
    expect(view.notice).toEqual({
      tone: "info",
      title: "LLM enrichment is unavailable",
      message:
        "LLM brief enrichment is disabled because OPENROUTER_API_KEY is not set.",
    });
  });

  it("warns when enrichment failed and labels a competitor median target", () => {
    const result: ContentBriefResult = {
      status: "unavailable",
      reason: "llm_unavailable",
      message: "LLM brief enrichment failed for this request.",
      skeleton: skeleton({
        targetWordCount: 1650,
        targetWordCountBasis: "competitor_median",
        warnings: ["Only 1 organic result was found for this keyword."],
      }),
    };
    const view = buildBriefView(result);

    expect(view.notice?.tone).toBe("warn");
    expect(view.targetWordCountNote).toBe("Median of competing pages");
    expect(view.warnings).toEqual([
      "Only 1 organic result was found for this keyword.",
    ]);
  });
});

describe("briefForArticle", () => {
  it("sends the enriched outline the screen shows", () => {
    const brief = briefForArticle(enriched());

    expect(brief.h1).toBe("Kids Clothing Online: What to Buy");
    expect(brief.h2Candidates).toEqual([
      { text: "How to choose kids clothing", frequency: 0, derivedFrom: [] },
      { text: "Boys shoes", frequency: 0, derivedFrom: [] },
      { text: "Returns", frequency: 0, derivedFrom: [] },
    ]);
    expect(brief.entities).toEqual([
      { name: "free shipping", frequency: 0 },
      { name: "organic cotton", frequency: 0 },
    ]);
    expect(brief.targetWordCount).toBe(1850);
    expect(brief.keyword).toBe("kids clothing online");
  });

  it("sends the skeleton unchanged when enrichment was unavailable", () => {
    const result = unavailable();
    expect(briefForArticle(result)).toEqual(result.skeleton);
  });
});

describe("coverageRows", () => {
  it("lists section scores with matched and missing requirements", () => {
    const rows = coverageRows(report());

    expect(rows.map((row) => [row.key, row.label, row.score])).toEqual([
      ["h2", "H2 headings", 33],
      ["entity", "Entities", 100],
      ["wordCount", "Word count", 92],
    ]);
    expect(rows[0]).toMatchObject({
      detail: "1 of 3 covered",
      matched: ["Boys shoes"],
      missing: ["How to choose kids clothing", "Returns"],
    });
    expect(rows[1]).toMatchObject({ detail: "2 of 2 mentioned" });
    expect(rows[2].detail).toBe("1100 of 1200 words (short of target)");
    expect(rows[2].matched).toEqual([]);
  });

  it("says there is nothing to cover for an empty brief section", () => {
    const rows = coverageRows(
      report({
        h2Coverage: { matched: [], missing: [], score: 100 },
        entityCoverage: { matched: [], missing: [], score: 100 },
        wordCount: { actual: 1300, target: 1200, status: "over", score: 100 },
      }),
    );

    expect(rows[0].detail).toBe("No requirements in the brief");
    expect(rows[1].detail).toBe("No requirements in the brief");
    expect(rows[2].detail).toBe("1300 of 1200 words (over target)");
  });
});

describe("coverageTone", () => {
  it("bands scores at 80 and 50", () => {
    expect(coverageTone(100)).toBe("good");
    expect(coverageTone(80)).toBe("good");
    expect(coverageTone(79)).toBe("fair");
    expect(coverageTone(50)).toBe("fair");
    expect(coverageTone(49)).toBe("poor");
    expect(coverageTone(0)).toBe("poor");
  });
});

describe("articleFilename", () => {
  it("slugs the keyword into a markdown filename", () => {
    expect(articleFilename("Kids Clothing Online")).toBe(
      "kids-clothing-online-article.md",
    );
    expect(articleFilename("  Best Kids' Clothing!! ")).toBe(
      "best-kids-clothing-article.md",
    );
    expect(articleFilename("детски дрехи")).toBe("детски-дрехи-article.md");
    expect(articleFilename("???")).toBe("content-article.md");
  });
});
