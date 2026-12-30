import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as AuditRepositoryModule from "@/server/features/audit/repositories/AuditRepository";
import type * as AuditQueriesModule from "@/server/features/audit/repositories/auditResultsQueries";
import type * as OpenRouterModule from "@/server/lib/openrouter";
import type * as OrganicSerpsModule from "@/server/lib/organic-serps";
import type * as ResearchSpendModule from "@/server/billing/researchSpend";
import type * as SerpSourceModule from "@/server/features/content/serpSource";
import { asSchema } from "ai";
import { z } from "zod";
import { billResearchSpend } from "@/server/billing/researchSpend";
import {
  listAuditIssues,
  listAuditPages,
} from "@/server/features/audit/repositories/auditResultsQueries";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import { ProjectService } from "@/server/features/projects/services/ProjectService";
import { AppError } from "@/server/lib/errors";
import { researchSerp } from "@/server/lib/organic-serps";
import { getOpenRouterProvider } from "@/server/lib/openrouter";
import { makeToolContext } from "@/server/mcp/tools/tool-test-support";
import { StarterSkill, type Activity } from "@/types/schemas/agent";
import { COMPLETED_AUDIT } from "./actionPlanFixtures";
import { createAgentTools } from "./tools";

const auditMocks = vi.hoisted(() => ({
  getLatestAuditForProject: vi.fn(),
  getAuditForProject: vi.fn(),
}));
const auditQueryMocks = vi.hoisted(() => ({
  listAuditIssues: vi.fn(),
  listAuditPages: vi.fn(),
}));
const serpMocks = vi.hoisted(() => ({ researchSerp: vi.fn() }));
const billingMocks = vi.hoisted(() => ({
  billResearchSpend: vi.fn().mockResolvedValue(undefined),
}));
const openRouterMocks = vi.hoisted(() => ({
  getOpenRouterProvider: vi.fn().mockResolvedValue(null),
  getResearchModel: vi.fn(),
}));
const serpSourceMocks = vi.hoisted(() => ({
  createContentSerpSource: vi.fn(),
}));

vi.mock("cloudflare:workers", () => ({ env: {}, waitUntil: vi.fn() }));
vi.mock("@/server/features/projects/services/ProjectService", () => ({
  ProjectService: { getAccessibleProject: vi.fn().mockResolvedValue(null) },
}));
vi.mock(
  "@/server/features/audit/repositories/AuditRepository",
  async (importOriginal) => {
    const actual = await importOriginal<typeof AuditRepositoryModule>();
    return {
      ...actual,
      AuditRepository: { ...actual.AuditRepository, ...auditMocks },
    };
  },
);
vi.mock(
  "@/server/features/audit/repositories/auditResultsQueries",
  async (importOriginal) => {
    const actual = await importOriginal<typeof AuditQueriesModule>();
    return { ...actual, ...auditQueryMocks };
  },
);
vi.mock("@/server/lib/organic-serps", async (importOriginal) => {
  const actual = await importOriginal<typeof OrganicSerpsModule>();
  return { ...actual, ...serpMocks };
});
vi.mock("@/server/billing/researchSpend", async (importOriginal) => {
  const actual = await importOriginal<typeof ResearchSpendModule>();
  return { ...actual, ...billingMocks };
});
vi.mock("@/server/lib/openrouter", async (importOriginal) => {
  const actual = await importOriginal<typeof OpenRouterModule>();
  return { ...actual, ...openRouterMocks };
});
vi.mock("@/server/features/content/serpSource", async (importOriginal) => {
  const actual = await importOriginal<typeof SerpSourceModule>();
  return {
    ...actual,
    createContentSerpSource: (
      options: Parameters<typeof actual.createContentSerpSource>[0],
    ) => {
      serpSourceMocks.createContentSerpSource(options);
      return actual.createContentSerpSource(options);
    },
  };
});

it("keeps project selection out of agent tools and authorizes the current project", async () => {
  const { tools, actions } = createAgentTools("selected", []);
  const schema = asSchema(tools.scrape_page.inputSchema);
  expect((await schema.jsonSchema).properties).not.toHaveProperty("projectId");
  const scrape = actions.get("scrape_page");
  if (!scrape) throw new Error("Missing scrape action");
  for (const input of [{}, { projectId: "another" }]) {
    const item = { title: scrape.title };
    await scrape.run(
      { ...input, url: "https://example.com" },
      makeToolContext({ userId: "user", role: "member" }),
      item,
    );
    expect(ProjectService.getAccessibleProject).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: "user" }),
      "selected",
    );
    expect(item).toMatchObject({ failed: true });
  }
  expect(ProjectService.getAccessibleProject).toHaveBeenCalledTimes(2);
});

it("ignores only projectId when the SDK validates a strict project tool", async () => {
  const { tools } = createAgentTools("selected", []);
  const schema = asSchema(tools.search_local_businesses.inputSchema);
  const input = { near: { latitude: 48, longitude: -122, radiusKm: 5 } };
  expect(await schema.validate?.({ ...input, projectId: "another" })).toEqual({
    success: true,
    value: input,
  });
  expect(
    await schema.validate?.({ ...input, keyword: "plumber" }),
  ).toMatchObject({
    success: false,
  });
});

it("only lets a report run create a private report, even given a public report ID", async () => {
  const skill = StarterSkill.SeoAudit;
  const { tools, actions } = createAgentTools("selected", [], skill, true);
  const report = {
    title: "SEO audit",
    html: "<html></html>",
    summary: "Fix the missing page",
  };
  const save = asSchema(tools.save_report.inputSchema);
  expect(
    await save.validate?.({
      ...report,
      reportId: "shared",
      skill: "seo-report",
    }),
  ).toEqual({
    success: true,
    value: report,
  });
  for (const name of [
    "set_report_sharing",
    "delete_report",
    "save_keywords",
    "run_site_audit",
    "search_chat_history",
  ]) {
    expect(actions.has(name)).toBe(false);
  }
});

// ─── P5.1: SEO action-plan tools ────────────────────────────────────────────

const PROJECT = {
  id: "selected",
  organizationId: "org_123",
  name: "Kids Shop",
  brandName: null,
  domain: "shop.example",
  locationCode: 2840,
  languageCode: "en",
  createdAt: "2026-12-01T00:00:00.000Z",
  archivedAt: null,
  aiResearchKeywords: null,
  indexnowKey: null,
  analyticsProvider: null,
};

const HOME = "https://shop.example/";
const SIZING = "https://shop.example/sizing";

type IssueRow = Awaited<ReturnType<typeof listAuditIssues>>[number];
type PageRow = Awaited<ReturnType<typeof listAuditPages>>["rows"][number];
type SerpItem = Awaited<ReturnType<typeof researchSerp>>[number];

function issueRow(
  id: string,
  pageUrl: string,
  issueType: string,
  severity: "critical" | "warning",
): IssueRow {
  return { id, pageUrl, issueType, severity, detailsJson: null };
}

const ISSUE_ROWS: IssueRow[] = [
  issueRow("issue_1", HOME, "missing-title", "critical"),
  issueRow("issue_2", SIZING, "missing-title", "critical"),
  issueRow("issue_3", HOME, "missing-meta-description", "warning"),
];

function pageRow(url: string, metaDescription: string): PageRow {
  return {
    id: url,
    url,
    statusCode: 200,
    redirectUrl: null,
    title: "",
    metaDescription,
    h1Count: 1,
    wordCount: 400,
    imagesTotal: 4,
    imagesMissingAlt: 0,
    fetchClass: "ok",
    responseTimeMs: 300,
    isIndexable: true,
    crawlDepth: 0,
    inSitemap: true,
    internalLinkCount: 3,
    missingTitle: true,
  };
}

const PAGE_ROWS: PageRow[] = [
  pageRow(HOME, ""),
  pageRow(SIZING, "Compare kids clothing sizes."),
];

function serpItem(
  rank: number,
  title: string,
  url: string,
  description: string,
): SerpItem {
  return { type: "organic", rank_group: rank, title, url, description };
}

const SERP_ITEMS: SerpItem[] = [
  serpItem(
    1,
    "Best Kids Clothing Online | ShopKids",
    "https://shopkids.example/kids-clothing",
    "Shop organic cotton kids clothing with a size chart and free shipping on orders over 50.",
  ),
  serpItem(
    2,
    "Best Kids Clothing Online - 2026 Guide | TrendyKid",
    "https://trendykid.example/guide",
    "Our kids clothing guide covers organic cotton fabrics, a printable size chart, and free shipping returns.",
  ),
  serpItem(
    3,
    "Kids Clothing Online: Sizing Guide | FitKids",
    "https://fitkids.example/sizing",
    "Compare kids clothing brands by size chart accuracy and organic cotton certification. Free shipping available.",
  ),
];

const context = () => makeToolContext({ userId: "user", role: "member" });

async function runTool(name: string, input: unknown, projectId = "selected") {
  const agent = createAgentTools(projectId, []);
  const action = agent.actions.get(name);
  if (!action) throw new Error(`Missing ${name} action`);
  const item: Activity = { title: action.title };
  const output = await action.run(input, context(), item);
  return { agent, item, output };
}

describe("SEO action-plan tools", () => {
  beforeEach(() => {
    vi.mocked(ProjectService.getAccessibleProject).mockReset();
    vi.mocked(ProjectService.getAccessibleProject).mockResolvedValue(PROJECT);
    vi.mocked(AuditRepository.getLatestAuditForProject).mockReset();
    vi.mocked(AuditRepository.getAuditForProject).mockReset();
    vi.mocked(listAuditIssues).mockReset();
    vi.mocked(listAuditPages).mockReset();
    vi.mocked(researchSerp).mockReset();
    vi.mocked(billResearchSpend).mockClear();
    vi.mocked(getOpenRouterProvider).mockReset();
    vi.mocked(getOpenRouterProvider).mockResolvedValue(null);
    serpSourceMocks.createContentSerpSource.mockClear();
  });

  it("ranks the latest audit's fixes, most important fix first", async () => {
    vi.mocked(AuditRepository.getLatestAuditForProject).mockResolvedValueOnce(
      COMPLETED_AUDIT,
    );
    vi.mocked(listAuditIssues).mockResolvedValueOnce(ISSUE_ROWS);
    vi.mocked(listAuditPages).mockResolvedValueOnce({
      rows: PAGE_ROWS,
      totalCount: PAGE_ROWS.length,
    });

    const { item, output } = await runTool("audit_top_fixes", { limit: 2 });

    expect(AuditRepository.getLatestAuditForProject).toHaveBeenCalledWith(
      "selected",
    );
    expect(output.text).toContain("most important fix first");
    expect(output.text).toContain("Missing title tag");
    expect(output.text).toContain(HOME);
    expect(output.text).toContain("Suggested value:");
    expect(output.text).toContain("Showing the top 2 of 3 fixes.");
    expect(item).not.toHaveProperty("failed");
    expect(item.url).toContain("auditId=audit_1");
    // The critical missing-title fixes rank above the warning meta description.
    const structured = z
      .object({
        auditId: z.string(),
        total: z.number(),
        fixes: z.array(
          z.object({ issueType: z.string(), pageUrl: z.string() }),
        ),
      })
      .parse(JSON.parse(output.text.split("\n").at(-1) ?? ""));
    expect(structured).toMatchObject({ auditId: "audit_1", total: 3 });
    expect(structured.fixes).toHaveLength(2);
    expect(structured.fixes.map((fix) => fix.issueType)).toEqual([
      "missing-title",
      "missing-title",
    ]);
  });

  it("reports a project with no audit yet without failing", async () => {
    vi.mocked(AuditRepository.getLatestAuditForProject).mockResolvedValueOnce(
      undefined,
    );

    const { item, output } = await runTool("audit_top_fixes", {});

    expect(output.text).toContain("No audits exist for this project yet");
    expect(listAuditIssues).not.toHaveBeenCalled();
    expect(item).not.toHaveProperty("failed");
  });

  it("builds a brief skeleton from the project's market and shows LLM enrichment as unavailable", async () => {
    vi.mocked(researchSerp).mockImplementationOnce(async (_query, onBilled) => {
      onBilled("dataforseo", 0.001);
      return SERP_ITEMS;
    });

    const { item, output } = await runTool("content_brief", {
      keyword: "kids clothing online",
    });

    expect(researchSerp).toHaveBeenCalledWith(
      {
        keyword: "kids clothing online",
        locationCode: 2840,
        languageCode: "en",
        depth: 10,
      },
      expect.any(Function),
      expect.anything(),
    );
    expect(output.text).toContain('Content brief for "kids clothing online"');
    expect(output.text).toContain("H1: Kids Clothing Online");
    expect(output.text).toContain("organic cotton");
    expect(output.text).toContain(
      "LLM enrichment: unavailable (needs_openrouter_key)",
    );
    expect(output.text).toContain("OPENROUTER_API_KEY");
    expect(item).not.toHaveProperty("failed");
    expect(billResearchSpend).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "selected" }),
      [
        expect.objectContaining({
          provider: "dataforseo",
          creditFeature: "keyword_research",
          operation: "content_brief",
          costUsd: 0.001,
        }),
      ],
    );
  });

  it("uses a supported locale language for the SERP lookup", async () => {
    vi.mocked(researchSerp).mockResolvedValueOnce(SERP_ITEMS);

    const { output } = await runTool("content_brief", {
      keyword: "детски дрехи онлайн",
      locale: "bg-BG",
    });

    expect(researchSerp).toHaveBeenCalledWith(
      expect.objectContaining({ languageCode: "bg", locationCode: 2840 }),
      expect.any(Function),
      expect.anything(),
    );
    expect(output.text).toContain("LLM enrichment: unavailable");
    // The brief uses the shared content SERP source, not an inline copy.
    expect(serpSourceMocks.createContentSerpSource).toHaveBeenCalledWith(
      expect.objectContaining({ project: PROJECT, locale: "bg-BG", spend: [] }),
    );
  });

  it("keeps the failure in the tool result when the SERP lookup fails", async () => {
    vi.mocked(researchSerp).mockRejectedValueOnce(
      new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Search results are unavailable right now.",
      ),
    );

    const { item, output } = await runTool("content_brief", {
      keyword: "kids clothing online",
    });

    expect(item).toHaveProperty("failed", true);
    expect(output.text).toContain("Search results are unavailable right now.");
    expect(billResearchSpend).not.toHaveBeenCalled();
  });

  it("refuses the brief when the current project is not accessible", async () => {
    vi.mocked(ProjectService.getAccessibleProject).mockRejectedValueOnce(
      new AppError(
        "NOT_FOUND",
        "This project isn't available to you, so no content brief was built.",
      ),
    );

    const { item, output } = await runTool("content_brief", {
      keyword: "kids clothing online",
    });

    expect(item).toHaveProperty("failed", true);
    expect(output.text).toContain("isn't available");
    expect(researchSerp).not.toHaveBeenCalled();
    expect(billResearchSpend).not.toHaveBeenCalled();
  });
});
