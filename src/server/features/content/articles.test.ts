import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateText, getOpenRouterProvider, getResearchModel } = vi.hoisted(
  () => ({
    generateText:
      vi.fn<
        (options: {
          model: unknown;
          system: string;
          prompt: string;
        }) => Promise<{ text?: string }>
      >(),
    getOpenRouterProvider: vi.fn<() => Promise<unknown>>(),
    getResearchModel: vi.fn<(effort: string) => Promise<unknown>>(),
  }),
);

vi.mock("ai", () => ({
  generateText,
  Output: { object: (value: unknown) => value },
}));

vi.mock("@/server/lib/openrouter", () => ({
  getOpenRouterProvider,
  getResearchModel,
}));

vi.mock("./coverage", async (importOriginal) => {
  const actual = await importOriginal<typeof coverageModule>();
  return {
    ...actual,
    scoreCoverage: vi.fn(actual.scoreCoverage),
  };
});

import type * as coverageModule from "./coverage";
import { scoreCoverage } from "./coverage";
import type { ContentBriefSkeleton } from "./briefs";
import {
  ARTICLE_GENERATION_FAILED_MESSAGE,
  ARTICLE_OPENROUTER_KEY_MISSING_MESSAGE,
  generateArticle,
} from "./articles";

const brief: ContentBriefSkeleton = {
  keyword: "kids clothing online",
  locale: "en-US",
  h1: "Kids Clothing Online",
  h2Candidates: [
    {
      text: "Sizing Guide",
      frequency: 2,
      derivedFrom: ["Kids Clothing Online: Sizing Guide"],
    },
    {
      text: "2026 Guide",
      frequency: 1,
      derivedFrom: ["Best Kids Clothing Online - 2026 Guide"],
    },
  ],
  entities: [
    { name: "organic cotton", frequency: 4 },
    { name: "size chart", frequency: 4 },
  ],
  targetWordCount: 62,
  targetWordCountBasis: "competitor_median",
  competingHeadings: [
    "Kids Clothing Online: Sizing Guide",
    "Best Kids Clothing Online - 2026 Guide",
  ],
  resultsAnalyzed: 5,
  warnings: [],
};

const articleMarkdown = `# Kids Clothing Online

## Sizing Guide

Find the right fit with our size chart. Measure your child at home before you order and compare every brand.

## 2026 Guide

Look for organic cotton fabrics and check the return policy before buying. Good stores offer free exchanges and clear delivery times.

Buying kids clothing online is easier when you compare sizes first and read reviews.
`;

beforeEach(() => {
  vi.clearAllMocks();
  getOpenRouterProvider.mockResolvedValue({ chat: vi.fn() });
  getResearchModel.mockResolvedValue({ modelId: "test-model" });
  generateText.mockResolvedValue({ text: articleMarkdown });
});

describe("generateArticle", () => {
  it("returns a typed unavailable result without calling the model when no provider is configured", async () => {
    getOpenRouterProvider.mockResolvedValue(null);
    const result = await generateArticle(brief);
    expect(result).toEqual({
      status: "unavailable",
      reason: "needs_openrouter_key",
      message: ARTICLE_OPENROUTER_KEY_MISSING_MESSAGE,
    });
    expect(getResearchModel).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
    expect(scoreCoverage).not.toHaveBeenCalled();
  });

  it("generates markdown through the openrouter client and scores it against the brief", async () => {
    const result = await generateArticle(brief);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") throw new Error("expected ok result");
    expect(result.articleMarkdown).toBe(articleMarkdown.trim());
    expect(getResearchModel).toHaveBeenCalledWith("low");
    expect(generateText).toHaveBeenCalledTimes(1);
    const request = generateText.mock.calls[0]?.[0];
    expect(request?.model).toEqual({ modelId: "test-model" });
    expect(request?.system).toContain("Markdown");
    expect(request?.prompt).toContain("kids clothing online");
    expect(request?.prompt).toContain("Sizing Guide");
    expect(request?.prompt).toContain("organic cotton");
    expect(request?.prompt).toContain("62");
    expect(scoreCoverage).toHaveBeenCalledWith(articleMarkdown.trim(), brief);
    expect(result.coverageReport.h2Coverage.matched).toEqual([
      "Sizing Guide",
      "2026 Guide",
    ]);
    expect(result.coverageReport.entityCoverage.matched).toEqual([
      "organic cotton",
      "size chart",
    ]);
    expect(result.coverageReport.wordCount).toMatchObject({
      actual: 62,
      target: 62,
      status: "met",
      score: 100,
    });
    expect(result.coverageReport.overallScore).toBe(100);
  });

  it("returns a typed unavailable result instead of throwing when the model call fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    generateText.mockRejectedValueOnce(new Error("upstream failed"));
    const result = await generateArticle(brief);
    expect(result).toEqual({
      status: "unavailable",
      reason: "llm_unavailable",
      message: ARTICLE_GENERATION_FAILED_MESSAGE,
    });
    expect(warn).toHaveBeenCalled();
    expect(scoreCoverage).not.toHaveBeenCalled();
  });

  it("returns a typed unavailable result when the model answers with empty markdown", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    generateText.mockResolvedValueOnce({ text: "   \n " });
    const result = await generateArticle(brief);
    expect(result).toEqual({
      status: "unavailable",
      reason: "llm_unavailable",
      message: ARTICLE_GENERATION_FAILED_MESSAGE,
    });
    expect(warn).toHaveBeenCalled();
    expect(scoreCoverage).not.toHaveBeenCalled();
  });

  it("rejects a malformed brief before spending a model call", async () => {
    await expect(
      generateArticle({ ...brief, targetWordCount: 0 }),
    ).rejects.toThrow("positive number");
    expect(generateText).not.toHaveBeenCalled();
  });
});
