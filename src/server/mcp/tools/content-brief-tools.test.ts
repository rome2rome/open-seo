import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/server/lib/errors";
import { ARTICLE_GENERATION_FAILED_MESSAGE } from "@/server/features/content/articles";
import { OPENROUTER_KEY_MISSING_MESSAGE } from "@/server/features/content/briefs";
import { contentBriefTool } from "./content-brief-tools";
import { makeToolContext, textContent } from "./tool-test-support";

const mocks = vi.hoisted(() => ({
  getAccessibleProject: vi.fn(),
  researchSerp: vi.fn<
    (
      query: {
        keyword: string;
        locationCode: number;
        languageCode: string;
        depth: number;
      },
      onBilled: (provider: string, costUsd: number) => void,
      signal?: AbortSignal,
    ) => Promise<
      Array<{
        rank_group?: number;
        rank_absolute?: number;
        title?: string;
        url?: string;
        breadcrumb?: string;
        description?: string;
      }>
    >
  >(),
  billResearchSpend: vi.fn(),
  getOpenRouterProvider: vi.fn<() => Promise<unknown>>(),
  getResearchModel: vi.fn<(effort: string) => Promise<unknown>>(),
  generateText: vi.fn<
    (options: { model: unknown; system: string; prompt: string }) => Promise<{
      output?: unknown;
      text?: string;
    }>
  >(),
}));

vi.mock("cloudflare:workers", () => ({
  env: {},
  waitUntil: vi.fn(),
  DurableObject: class {
    readonly ctx = null;
  },
}));
vi.mock("@/server/features/projects/services/ProjectService", () => ({
  ProjectService: {
    getAccessibleProject: mocks.getAccessibleProject,
  },
}));
vi.mock("@/server/lib/organic-serps", () => ({
  researchSerp: mocks.researchSerp,
}));
vi.mock("@/server/billing/researchSpend", () => ({
  billResearchSpend: mocks.billResearchSpend,
}));
vi.mock("@/server/lib/openrouter", () => ({
  getOpenRouterProvider: mocks.getOpenRouterProvider,
  getResearchModel: mocks.getResearchModel,
}));
vi.mock("ai", () => ({
  generateText: mocks.generateText,
  Output: { object: (value: unknown) => value },
}));

const toolContext = makeToolContext();
const keyword = "kids clothing online";

const serpItems = [
  {
    rank_group: 1,
    title: "Best Kids Clothing Online | ShopKids",
    url: "https://shopkids.example/kids-clothing",
    breadcrumb: "shopkids.example › kids-clothing",
    description:
      "Shop organic cotton kids clothing with a size chart and free shipping on orders over 50.",
  },
  {
    rank_group: 2,
    title: "Best Kids Clothing Online - 2026 Guide | TrendyKid",
    url: "https://trendykid.example/guide",
    breadcrumb: "trendykid.example › guide",
    description:
      "Our kids clothing guide covers organic cotton fabrics, a printable size chart, and free shipping returns.",
  },
  {
    rank_group: 3,
    title: "Kids Clothing Online: Sizing Guide | FitKids",
    url: "https://fitkids.example/sizing",
    breadcrumb: "fitkids.example › sizing",
    description:
      "Compare kids clothing brands by size chart accuracy and organic cotton certification. Free shipping available.",
  },
  {
    rank_group: 4,
    title: "Guide to Kids Clothing Online | ParentPick",
    url: "https://parentpick.example/guide",
    breadcrumb: "parentpick.example › guide",
    description:
      "Read reviews of kids clothing stores, sizing tips, and organic cotton quality before you buy.",
  },
  {
    rank_group: 5,
    title: "Kids Clothing Online Reviews | ReviewHub",
    url: "https://reviewhub.example/reviews",
    breadcrumb: "reviewhub.example › reviews",
    description:
      "Honest reviews of kids clothing shops, delivery times, and size chart reliability.",
  },
];

const enrichedBrief = {
  h1: "Kids Clothing Online: The Complete Guide",
  h2: ["Best Kids Clothing Online", "Sizing Guide"],
  entities: ["organic cotton", "size chart", "free shipping"],
  targetWordCount: 1500,
  competingHeadings: [
    "Best Kids Clothing Online",
    "Best Kids Clothing Online - 2026 Guide | TrendyKid",
  ],
};

const articleMarkdown = `# Kids Clothing Online: The Complete Guide

## Best Kids Clothing Online

Shop organic cotton kids clothing with a size chart and free shipping.

## Sizing Guide

Compare every brand using the size chart before ordering.
`;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAccessibleProject.mockResolvedValue({
    id: "project_1",
    locationCode: 2840,
    languageCode: "en",
  });
  mocks.researchSerp.mockImplementation(async (_query, onBilled) => {
    onBilled("dataforseo", 0.00216);
    return serpItems;
  });
  mocks.billResearchSpend.mockResolvedValue(undefined);
  mocks.getOpenRouterProvider.mockResolvedValue({ chat: vi.fn() });
  mocks.getResearchModel.mockResolvedValue({ modelId: "test-model" });
});

describe("content_brief", () => {
  it("returns the brief skeleton with a note when LLM enrichment is gated", async () => {
    mocks.getOpenRouterProvider.mockResolvedValue(null);

    const result = await contentBriefTool.handler(
      { projectId: "project_1", keyword, locale: "en-US" },
      toolContext,
    );

    expect(mocks.researchSerp).toHaveBeenCalledTimes(1);
    expect(mocks.researchSerp.mock.calls[0]?.[0]).toEqual({
      keyword,
      locationCode: 2840,
      languageCode: "en",
      depth: 10,
    });
    expect(mocks.billResearchSpend).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org_123",
        projectId: "project_1",
      }),
      [
        {
          provider: "dataforseo",
          creditFeature: "keyword_research",
          operation: "content_brief",
          costUsd: 0.00216,
        },
      ],
    );
    expect(mocks.generateText).not.toHaveBeenCalled();

    const text = textContent(result);
    expect(text).toContain('Content brief for "kids clothing online"');
    expect(text).toContain("H1: Kids Clothing Online");
    expect(text).toContain("Target word count: 1200");
    expect(text).toContain("Sizing Guide");
    expect(text).toContain("organic cotton");
    expect(text).toContain(OPENROUTER_KEY_MISSING_MESSAGE);

    const structured = await contentBriefTool.config.outputSchema.parseAsync(
      result.structuredContent,
    );
    expect(structured).toMatchObject({
      keyword,
      brief: {
        status: "unavailable",
        reason: "needs_openrouter_key",
        note: OPENROUTER_KEY_MISSING_MESSAGE,
        h1: "Kids Clothing Online",
        targetWordCount: 1200,
        resultsAnalyzed: 5,
      },
    });
    expect(structured.article).toBeUndefined();
  });

  it("returns the LLM-enriched brief when the gate is open", async () => {
    mocks.generateText.mockResolvedValueOnce({ output: enrichedBrief });

    const result = await contentBriefTool.handler(
      { projectId: "project_1", keyword, locale: "bg-BG" },
      toolContext,
    );

    expect(mocks.researchSerp.mock.calls[0]?.[0]).toMatchObject({
      languageCode: "bg",
      locationCode: 2840,
    });
    expect(mocks.generateText).toHaveBeenCalledTimes(1);

    const structured = await contentBriefTool.config.outputSchema.parseAsync(
      result.structuredContent,
    );
    expect(structured.brief).toMatchObject({
      status: "enriched",
      enriched: enrichedBrief,
      h1: "Kids Clothing Online",
    });
    expect(structured.brief?.note).toBeUndefined();
    expect(textContent(result)).toContain(enrichedBrief.h1);
  });

  it("adds an article with its coverage summary when includeArticle is true and the gate is open", async () => {
    mocks.generateText
      .mockResolvedValueOnce({ output: enrichedBrief })
      .mockResolvedValueOnce({ text: articleMarkdown });

    const result = await contentBriefTool.handler(
      { projectId: "project_1", keyword, includeArticle: true },
      toolContext,
    );

    expect(mocks.generateText).toHaveBeenCalledTimes(2);
    const articlePrompt = mocks.generateText.mock.calls[1]?.[0].prompt;
    expect(articlePrompt).toContain(enrichedBrief.h1);
    expect(articlePrompt).toContain("Sizing Guide");
    expect(articlePrompt).toContain("1500");

    const structured = await contentBriefTool.config.outputSchema.parseAsync(
      result.structuredContent,
    );
    expect(structured.article).toMatchObject({
      status: "ok",
      articleMarkdown: articleMarkdown.trim(),
      coverageReport: {
        h2Coverage: { matched: ["Best Kids Clothing Online", "Sizing Guide"] },
        entityCoverage: {
          matched: ["organic cotton", "size chart", "free shipping"],
        },
      },
    });
    expect(structured.article?.coverageReport?.summary).toContain(
      "Covered 2/2 H2 headings and 3/3 entities",
    );

    const text = textContent(result);
    expect(text).toContain(articleMarkdown.trim());
    expect(text).toContain("Coverage:");
    expect(text).toContain("Overall score:");
  });

  it("skips the article with a note when includeArticle is true and the gate is closed", async () => {
    mocks.getOpenRouterProvider.mockResolvedValue(null);

    const result = await contentBriefTool.handler(
      { projectId: "project_1", keyword, includeArticle: true },
      toolContext,
    );

    expect(mocks.generateText).not.toHaveBeenCalled();
    const structured = await contentBriefTool.config.outputSchema.parseAsync(
      result.structuredContent,
    );
    expect(structured.article).toMatchObject({
      status: "unavailable",
      reason: "needs_openrouter_key",
    });
    expect(textContent(result)).toContain("Article");
    expect(textContent(result)).toContain("OPENROUTER_API_KEY");
  });

  it("reports a failed article model call without failing the brief", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.generateText
      .mockResolvedValueOnce({ output: enrichedBrief })
      .mockRejectedValueOnce(new Error("upstream failed"));

    const result = await contentBriefTool.handler(
      { projectId: "project_1", keyword, includeArticle: true },
      toolContext,
    );

    const structured = await contentBriefTool.config.outputSchema.parseAsync(
      result.structuredContent,
    );
    expect(structured.brief?.status).toBe("enriched");
    expect(structured.article).toEqual({
      status: "unavailable",
      reason: "llm_unavailable",
      message: ARTICLE_GENERATION_FAILED_MESSAGE,
    });
    expect(textContent(result)).toContain(ARTICLE_GENERATION_FAILED_MESSAGE);
    warn.mockRestore();
  });

  it("returns a clean error result for an empty keyword without reading the SERP", async () => {
    const result = await contentBriefTool.handler(
      { projectId: "project_1", keyword: "   " },
      toolContext,
    );

    expect(result.isError).toBe(true);
    expect(textContent(result)).toContain(
      "Enter a keyword to build a content brief.",
    );
    expect(mocks.researchSerp).not.toHaveBeenCalled();
    expect(mocks.billResearchSpend).not.toHaveBeenCalled();
    const structured = await contentBriefTool.config.outputSchema.parseAsync(
      result.structuredContent,
    );
    expect(structured).toMatchObject({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message: "Enter a keyword to build a content brief.",
      },
    });
  });

  it("rejects an unknown project before any research", async () => {
    mocks.getAccessibleProject.mockResolvedValue(null);

    await expect(
      contentBriefTool.handler(
        { projectId: "project_1", keyword },
        toolContext,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.researchSerp).not.toHaveBeenCalled();
    expect(mocks.billResearchSpend).not.toHaveBeenCalled();
  });

  it("maps a SERP outage to an error result and still settles the spend", async () => {
    mocks.researchSerp.mockRejectedValue(
      new AppError("UPSTREAM_UNAVAILABLE", "Search provider is unavailable."),
    );

    const result = await contentBriefTool.handler(
      { projectId: "project_1", keyword },
      toolContext,
    );

    expect(result.isError).toBe(true);
    expect(textContent(result)).toContain(
      "The data provider had a temporary problem.",
    );
    expect(mocks.billResearchSpend).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "project_1" }),
      [],
    );
    const structured = await contentBriefTool.config.outputSchema.parseAsync(
      result.structuredContent,
    );
    expect(structured).toMatchObject({
      status: "error",
      error: { code: "UPSTREAM_UNAVAILABLE" },
    });
  });
});
