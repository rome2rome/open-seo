import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateText, getOpenRouterProvider, getResearchModel } = vi.hoisted(
  () => ({
    generateText: vi.fn(),
    getOpenRouterProvider: vi.fn(),
    getResearchModel: vi.fn(),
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

import {
  DEFAULT_TARGET_WORD_COUNT,
  OPENROUTER_KEY_MISSING_MESSAGE,
  deriveBriefSkeleton,
  enrichWithLlm,
  generateContentBrief,
  type ContentBrief,
  type SerpResult,
  type SerpSource,
} from "./briefs";

const keyword = "kids clothing online";

const serpResults: SerpResult[] = [
  {
    position: 1,
    title: "Best Kids Clothing Online | ShopKids",
    link: "https://shopkids.example/kids-clothing",
    displayed_link: "shopkids.example › kids-clothing",
    snippet:
      "Shop organic cotton kids clothing with a size chart and free shipping on orders over 50.",
    wordCount: 1200,
  },
  {
    position: 2,
    title: "Best Kids Clothing Online - 2026 Guide | TrendyKid",
    link: "https://trendykid.example/guide",
    displayed_link: "trendykid.example › guide",
    snippet:
      "Our kids clothing guide covers organic cotton fabrics, a printable size chart, and free shipping returns.",
    wordCount: 1800,
  },
  {
    position: 3,
    title: "Kids Clothing Online: Sizing Guide | FitKids",
    link: "https://fitkids.example/sizing",
    displayed_link: "fitkids.example › sizing",
    snippet:
      "Compare kids clothing brands by size chart accuracy and organic cotton certification. Free shipping available.",
    wordCount: 900,
  },
  {
    position: 4,
    title: "Guide to Kids Clothing Online | ParentPick",
    link: "https://parentpick.example/guide",
    displayed_link: "parentpick.example › guide",
    snippet:
      "Read reviews of kids clothing stores, sizing tips, and organic cotton quality before you buy.",
    wordCount: 2400,
  },
  {
    position: 5,
    title: "Kids Clothing Online Reviews | ReviewHub",
    link: "https://reviewhub.example/reviews",
    displayed_link: "reviewhub.example › reviews",
    snippet:
      "Honest reviews of kids clothing shops, delivery times, and size chart reliability.",
    wordCount: 1500,
  },
];

const enrichedBrief: ContentBrief = {
  h1: "Kids Clothing Online: The Complete Guide",
  h2: [
    "Kids Clothing Online",
    "Best Kids Clothing Online",
    "Sizing Guide",
    "2026 Guide",
  ],
  entities: ["organic cotton", "size chart", "free shipping"],
  targetWordCount: 1500,
  competingHeadings: [
    "Best Kids Clothing Online",
    "Best Kids Clothing Online - 2026 Guide | TrendyKid",
  ],
};

function stubSource(results: readonly SerpResult[]): SerpSource {
  return {
    fetchTopResults: vi.fn(async () => results),
  };
}

beforeEach(() => {
  getOpenRouterProvider.mockResolvedValue({ chat: vi.fn() });
  getResearchModel.mockResolvedValue({ modelId: "test-model" });
  generateText.mockResolvedValue({ output: enrichedBrief });
});

describe("deriveBriefSkeleton", () => {
  it("suggests the H1 from the keyword and lists the competing headings", () => {
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    expect(skeleton.keyword).toBe(keyword);
    expect(skeleton.h1).toBe("Kids Clothing Online");
    expect(skeleton.competingHeadings).toEqual([
      "Best Kids Clothing Online",
      "Best Kids Clothing Online - 2026 Guide",
      "Kids Clothing Online: Sizing Guide",
      "Guide to Kids Clothing Online",
      "Kids Clothing Online Reviews",
    ]);
    expect(skeleton.resultsAnalyzed).toBe(5);
    expect(skeleton.warnings).toEqual([]);
  });

  it("ranks H2 candidates by title-pattern frequency with their competing sources", () => {
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    expect(skeleton.h2Candidates.map(({ text }) => text)).toEqual([
      "Kids Clothing Online",
      "Best Kids Clothing Online",
      "Guide to Kids Clothing Online",
      "Kids Clothing Online Reviews",
      "2026 Guide",
      "Sizing Guide",
    ]);
    const [top, second] = skeleton.h2Candidates;
    expect(top.frequency).toBe(5);
    expect(top.derivedFrom).toEqual([
      "Best Kids Clothing Online",
      "Best Kids Clothing Online - 2026 Guide",
      "Kids Clothing Online: Sizing Guide",
      "Guide to Kids Clothing Online",
      "Kids Clothing Online Reviews",
    ]);
    expect(second.frequency).toBe(2);
    expect(second.derivedFrom).toEqual([
      "Best Kids Clothing Online",
      "Best Kids Clothing Online - 2026 Guide",
    ]);
    expect(skeleton.h2Candidates[4].frequency).toBe(1);
  });

  it("extracts entities from snippets ranked by how many results mention them", () => {
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    expect(skeleton.entities).toEqual([
      { name: "organic cotton", frequency: 4 },
      { name: "size chart", frequency: 4 },
      { name: "free shipping", frequency: 3 },
      { name: "reviews", frequency: 2 },
    ]);
    expect(skeleton.entities.map(({ name }) => name)).not.toContain("kids");
    expect(skeleton.entities.map(({ name }) => name)).not.toContain("clothing");
  });

  it("takes the target word count from the competitor median", () => {
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    expect(skeleton.targetWordCount).toBe(1500);
    expect(skeleton.targetWordCountBasis).toBe("competitor_median");
  });

  it("falls back to the default target word count when competitors carry no word count", () => {
    const results = serpResults.map(
      ({ wordCount: _wordCount, ...rest }) => rest,
    );
    const skeleton = deriveBriefSkeleton(keyword, results);
    expect(skeleton.targetWordCount).toBe(DEFAULT_TARGET_WORD_COUNT);
    expect(skeleton.targetWordCountBasis).toBe("default");
  });

  it("builds a complete skeleton without any LLM availability", () => {
    getOpenRouterProvider.mockResolvedValue(null);
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    expect(skeleton.h1).toBe("Kids Clothing Online");
    expect(skeleton.h2Candidates.length).toBeGreaterThan(0);
    expect(skeleton.entities.length).toBeGreaterThan(0);
    expect(skeleton.targetWordCount).toBe(1500);
    expect(getOpenRouterProvider).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it("degrades gracefully with fewer than three results", () => {
    const skeleton = deriveBriefSkeleton(keyword, serpResults.slice(0, 2));
    expect(skeleton.resultsAnalyzed).toBe(2);
    expect(skeleton.warnings).toEqual([
      expect.stringContaining("Only 2 organic results"),
    ]);
    // Both competing headings share these phrases; the more specific wins.
    expect(skeleton.h2Candidates[0]).toMatchObject({
      text: "Best Kids Clothing Online",
      frequency: 2,
    });
    expect(skeleton.h2Candidates.map(({ text }) => text)).toContain(
      "2026 Guide",
    );
    expect(skeleton.entities.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["organic cotton", "size chart"]),
    );
    // Median of 1200 and 1800.
    expect(skeleton.targetWordCount).toBe(1500);
  });

  it("handles an empty SERP without throwing", () => {
    const skeleton = deriveBriefSkeleton(keyword, []);
    expect(skeleton.resultsAnalyzed).toBe(0);
    expect(skeleton.h1).toBe("Kids Clothing Online");
    expect(skeleton.h2Candidates).toEqual([]);
    expect(skeleton.entities).toEqual([]);
    expect(skeleton.competingHeadings).toEqual([]);
    expect(skeleton.targetWordCount).toBe(DEFAULT_TARGET_WORD_COUNT);
    expect(skeleton.targetWordCountBasis).toBe("default");
    expect(skeleton.warnings).toEqual([
      "No organic results were found for this keyword.",
    ]);
  });

  it("rejects an empty keyword", () => {
    expect(() => deriveBriefSkeleton("   ", serpResults)).toThrow(
      "Enter a keyword to build a content brief.",
    );
  });
});

describe("enrichWithLlm", () => {
  it("returns a typed unavailable result when OPENROUTER_API_KEY is missing", async () => {
    getOpenRouterProvider.mockResolvedValue(null);
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    const result = await enrichWithLlm(skeleton);
    expect(result).toEqual({
      status: "unavailable",
      reason: "needs_openrouter_key",
      message: OPENROUTER_KEY_MISSING_MESSAGE,
      skeleton,
    });
    expect(result.status === "unavailable" && result.message).toContain(
      "OPENROUTER_API_KEY",
    );
    expect(getResearchModel).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it("enriches the skeleton through the openrouter client when configured", async () => {
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    const result = await enrichWithLlm(skeleton);
    expect(result).toEqual({
      status: "enriched",
      brief: enrichedBrief,
      skeleton,
    });
    expect(getResearchModel).toHaveBeenCalledWith("low");
    expect(generateText).toHaveBeenCalledTimes(1);
    const request = generateText.mock.calls[0]?.[0] as {
      model: unknown;
      prompt: string;
      system: string;
    };
    expect(request.model).toEqual({ modelId: "test-model" });
    expect(request.prompt).toContain("kids clothing online");
    expect(request.prompt).toContain("organic cotton");
    expect(request.prompt).toContain("Kids Clothing Online Reviews");
  });

  it("returns a typed unavailable result instead of throwing when the model answers invalid output", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    generateText.mockResolvedValueOnce({
      output: { h1: "", h2: [], entities: [], targetWordCount: 0 },
    });
    const skeleton = deriveBriefSkeleton(keyword, serpResults);
    const result = await enrichWithLlm(skeleton);
    expect(result).toMatchObject({
      status: "unavailable",
      reason: "llm_unavailable",
      skeleton,
    });
    expect(warn).toHaveBeenCalled();
  });
});

describe("generateContentBrief", () => {
  it("reads the SERP through the SerpSource port and returns the skeleton when LLM is gated", async () => {
    getOpenRouterProvider.mockResolvedValue(null);
    const source = stubSource(serpResults);
    const result = await generateContentBrief(
      { keyword, locale: "en-US" },
      source,
    );
    expect(source.fetchTopResults).toHaveBeenCalledWith({
      keyword,
      locale: "en-US",
      limit: 10,
    });
    expect(result.status).toBe("unavailable");
    expect(result.skeleton).toMatchObject({
      keyword,
      locale: "en-US",
      resultsAnalyzed: 5,
    });
  });

  it("returns the enriched brief when the SERP and LLM are available", async () => {
    const source = stubSource(serpResults);
    const result = await generateContentBrief({ keyword }, source);
    expect(source.fetchTopResults).toHaveBeenCalledWith({
      keyword,
      locale: null,
      limit: 10,
    });
    expect(result).toMatchObject({
      status: "enriched",
      brief: enrichedBrief,
      skeleton: { keyword, locale: null },
    });
  });
});
