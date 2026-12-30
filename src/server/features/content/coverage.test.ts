import { describe, expect, it } from "vitest";
import { AppError } from "@/server/lib/errors";
import type { ContentBriefSkeleton } from "./briefs";
import { scoreCoverage } from "./coverage";

function makeBrief(
  overrides: Partial<ContentBriefSkeleton> = {},
): ContentBriefSkeleton {
  return {
    keyword: "kids clothing online",
    locale: null,
    h1: "Kids Clothing Online",
    h2Candidates: [
      {
        text: "Kids Clothing Online",
        frequency: 5,
        derivedFrom: ["Best Kids Clothing Online"],
      },
      { text: "Sizing Guide", frequency: 2, derivedFrom: ["Sizing Guide"] },
    ],
    entities: [
      { name: "organic cotton", frequency: 4 },
      { name: "size chart", frequency: 4 },
    ],
    targetWordCount: 20,
    targetWordCountBasis: "default",
    competingHeadings: [],
    resultsAnalyzed: 0,
    warnings: [],
    ...overrides,
  };
}

function articleWithWordCount(wordCount: number): string {
  return Array.from(
    { length: wordCount },
    (_, index) => `word${index + 1}`,
  ).join(" ");
}

describe("scoreCoverage", () => {
  it("scores a fully covered article at 100", () => {
    const article = [
      "## Kids Clothing Online (2026)",
      "Compare **organic cotton** options and check the [size chart](https://shop.example/sizes).",
      "## Sizing Guide",
      "Fit notes for parents.",
    ].join("\n\n");
    // Tokens: 4 + 9 + 2 + 4 = 19, counting headings and link text.
    const expectedWords = 19;
    const brief = makeBrief({ targetWordCount: expectedWords });

    const report = scoreCoverage(article, brief);

    expect(report.overallScore).toBe(100);
    expect(report.h2Coverage).toEqual({
      matched: ["Kids Clothing Online", "Sizing Guide"],
      missing: [],
      score: 100,
    });
    expect(report.entityCoverage).toEqual({
      matched: ["organic cotton", "size chart"],
      missing: [],
      score: 100,
    });
    expect(report.wordCount).toMatchObject({
      actual: expectedWords,
      target: expectedWords,
      status: "met",
      score: 100,
    });
    expect(report.summary).toContain("2/2 H2");
    expect(report.summary).toContain("2/2 entities");
    expect(report.summary).toContain("met");
  });

  it("normalizes heading case, whitespace, punctuation, and containment", () => {
    const article = [
      "##   kids   clothing online.  ",
      "## The Complete Sizing Guide for Parents",
      "word one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen",
    ].join("\n\n");

    const report = scoreCoverage(article, makeBrief({ targetWordCount: 15 }));

    expect(report.h2Coverage.matched).toEqual([
      "Kids Clothing Online",
      "Sizing Guide",
    ]);
    expect(report.h2Coverage.missing).toEqual([]);
    expect(report.h2Coverage.score).toBe(100);
  });

  it("only treats level-two headings as H2 matches", () => {
    const article = [
      "# Kids Clothing Online",
      "### Sizing Guide",
      "## Unrelated Section",
      "Some body text.",
    ].join("\n\n");

    const report = scoreCoverage(article, makeBrief());

    expect(report.h2Coverage.matched).toEqual([]);
    expect(report.h2Coverage.missing).toEqual([
      "Kids Clothing Online",
      "Sizing Guide",
    ]);
    expect(report.h2Coverage.score).toBe(0);
  });

  it("accepts closing hashes on an H2 heading", () => {
    const article = "## Sizing Guide ##\n\nBody text.";

    const report = scoreCoverage(article, makeBrief());

    expect(report.h2Coverage.matched).toEqual(["Sizing Guide"]);
    expect(report.h2Coverage.missing).toEqual(["Kids Clothing Online"]);
    expect(report.h2Coverage.score).toBe(50);
  });

  it("matches entities case-insensitively after stripping markdown syntax", () => {
    const article = [
      "## Sizing Guide",
      "**ORGANIC   COTTON** is softer; see the [size chart](https://shop.example/chart).",
      "`organic cotton` also washes well.",
    ].join("\n\n");

    const report = scoreCoverage(article, makeBrief());

    expect(report.entityCoverage).toEqual({
      matched: ["organic cotton", "size chart"],
      missing: [],
      score: 100,
    });
  });

  it("reports missing entities with a proportional score", () => {
    const article = "## Unrelated\n\nOnly organic cotton is mentioned here.";

    const report = scoreCoverage(article, makeBrief());

    expect(report.entityCoverage).toEqual({
      matched: ["organic cotton"],
      missing: ["size chart"],
      score: 50,
    });
  });

  it("keeps H2 and entity matching independent", () => {
    const article =
      "## Kids Clothing Online\n\nThis article never names the materials.";

    const report = scoreCoverage(article, makeBrief());

    expect(report.h2Coverage.matched).toEqual(["Kids Clothing Online"]);
    expect(report.h2Coverage.missing).toEqual(["Sizing Guide"]);
    expect(report.entityCoverage.matched).toEqual([]);
    expect(report.entityCoverage.missing).toEqual([
      "organic cotton",
      "size chart",
    ]);
  });

  it("marks an article below target as short with a proportional word score", () => {
    const report = scoreCoverage(
      articleWithWordCount(5),
      makeBrief({ targetWordCount: 20 }),
    );

    expect(report.wordCount).toMatchObject({
      actual: 5,
      target: 20,
      status: "short",
      score: 25,
    });
  });

  it("marks an article above target as over with a full word score", () => {
    const report = scoreCoverage(
      articleWithWordCount(30),
      makeBrief({ targetWordCount: 20 }),
    );

    expect(report.wordCount).toMatchObject({
      actual: 30,
      target: 20,
      status: "over",
      score: 100,
    });
  });

  it("treats exactly the target word count as met", () => {
    const report = scoreCoverage(
      articleWithWordCount(20),
      makeBrief({ targetWordCount: 20 }),
    );

    expect(report.wordCount).toMatchObject({
      actual: 20,
      target: 20,
      status: "met",
      score: 100,
    });
  });

  it("scores an empty article as zero without throwing", () => {
    const report = scoreCoverage("", makeBrief());

    expect(report.overallScore).toBe(0);
    expect(report.h2Coverage).toEqual({
      matched: [],
      missing: ["Kids Clothing Online", "Sizing Guide"],
      score: 0,
    });
    expect(report.entityCoverage).toEqual({
      matched: [],
      missing: ["organic cotton", "size chart"],
      score: 0,
    });
    expect(report.wordCount).toMatchObject({
      actual: 0,
      target: 20,
      status: "short",
      score: 0,
    });
    expect(report.summary.length).toBeGreaterThan(0);
  });

  it("treats an empty brief as imposing no coverage requirements", () => {
    // Empty brief choice: an empty H2 list or entity list scores 100 because
    // there are no requirements to miss; word count still uses the target.
    const brief = makeBrief({ h2Candidates: [], entities: [] });

    const report = scoreCoverage(articleWithWordCount(5), brief);

    expect(report.h2Coverage).toEqual({ matched: [], missing: [], score: 100 });
    expect(report.entityCoverage).toEqual({
      matched: [],
      missing: [],
      score: 100,
    });
    expect(report.wordCount.status).toBe("short");
    // 0.5 * 100 + 0.3 * 100 + 0.2 * 25 = 85
    expect(report.overallScore).toBe(85);
  });

  it("ignores blank brief entries", () => {
    const brief = makeBrief({
      h2Candidates: [
        { text: "   ", frequency: 1, derivedFrom: [] },
        { text: "Sizing Guide", frequency: 1, derivedFrom: [] },
      ],
      entities: [{ name: "  ", frequency: 1 }],
    });

    const report = scoreCoverage("## Sizing Guide\n\nbody", brief);

    expect(report.h2Coverage.matched).toEqual(["Sizing Guide"]);
    expect(report.h2Coverage.missing).toEqual([]);
    expect(report.h2Coverage.score).toBe(100);
    expect(report.entityCoverage.score).toBe(100);
  });

  it("rejects non-string articles", () => {
    expect(() => scoreCoverage(null as unknown as string, makeBrief())).toThrow(
      AppError,
    );
    try {
      scoreCoverage(42 as unknown as string, makeBrief());
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("VALIDATION_ERROR");
    }
  });

  it("rejects a missing brief", () => {
    expect(() =>
      scoreCoverage(
        "## Sizing Guide",
        undefined as unknown as ContentBriefSkeleton,
      ),
    ).toThrow(AppError);
  });
});
