import { beforeEach, describe, expect, it, vi } from "vitest";
import { asSchema } from "ai";
import { z } from "zod";
import type * as AiResultRepositoryModule from "@/server/features/ai-visibility/repositories/aiVisibilityResultRepository";
import {
  getObservationSummaries,
  getRunSources,
} from "@/server/features/ai-visibility/repositories/aiVisibilityResultRepository";
import { loadAiTrend } from "@/server/features/ai-visibility/services/aiVisibilityTrend";
import { AppError } from "@/server/lib/errors";
import { makeToolContext } from "@/server/mcp/tools/tool-test-support";
import type { AiTrend, AiTrendMetric } from "@/shared/ai-visibility";
import type { Activity } from "@/types/schemas/agent";
import { createAgentTools } from "./tools";

const visibilityMocks = vi.hoisted(() => ({
  loadAiTrend: vi.fn(),
  getObservationSummaries: vi.fn(),
  getRunSources: vi.fn(),
}));

vi.mock("cloudflare:workers", () => ({ env: {}, waitUntil: vi.fn() }));
vi.mock("@/server/features/ai-visibility/services/aiVisibilityTrend", () => ({
  loadAiTrend: visibilityMocks.loadAiTrend,
  loadAiTrendBreakdown: vi.fn(),
}));
vi.mock(
  "@/server/features/ai-visibility/repositories/aiVisibilityResultRepository",
  async (importOriginal) => {
    const actual = await importOriginal<typeof AiResultRepositoryModule>();
    return {
      ...actual,
      getObservationSummaries: visibilityMocks.getObservationSummaries,
      getRunSources: visibilityMocks.getRunSources,
    };
  },
);

type ObservationSummary = Awaited<
  ReturnType<typeof AiResultRepositoryModule.getObservationSummaries>
>["observations"][number];
type MatchSummary = Awaited<
  ReturnType<typeof AiResultRepositoryModule.getObservationSummaries>
>["matches"][number];
type RunSourceRow = Awaited<
  ReturnType<typeof AiResultRepositoryModule.getRunSources>
>[number];

function metric(
  current: number | null,
  previous: number | null,
  change: number | null,
): AiTrendMetric {
  const cells = current === null ? 0 : 1;
  return {
    current,
    previous,
    change,
    matchedCells: cells && previous !== null ? 1 : 0,
    currentCells: cells,
    previousCells: previous === null ? 0 : 1,
  };
}

const COVERAGE = { runs: 1, expected: 2, answered: 2, noAnswer: 0, failed: 0 };
const NO_RUNS = { runs: 0, expected: 0, answered: 0, noAnswer: 0, failed: 0 };

const VISIBILITY_TREND: AiTrend = {
  days: 7,
  comparison: "comparable",
  current: {
    start: "2026-12-23T10:00:00.000Z",
    end: "2026-12-30T10:00:00.000Z",
    coverage: COVERAGE,
  },
  previous: {
    start: "2026-12-16T10:00:00.000Z",
    end: "2026-12-23T10:00:00.000Z",
    coverage: COVERAGE,
  },
  mentions: metric(50, 25, 25),
  citations: metric(25, 0, 25),
  engines: [
    {
      engine: "chatgpt",
      mentions: metric(100, 50, 50),
      citations: metric(50, 0, 50),
    },
    {
      engine: "gemini",
      mentions: metric(0, 50, -50),
      citations: metric(0, 0, 0),
    },
  ],
  runs: [
    {
      runId: "run_prev",
      createdAt: "2026-12-20T10:00:00.000Z",
      mentionRate: 25,
      citationRate: 0,
      coverage: COVERAGE,
    },
    {
      runId: "run_latest",
      createdAt: "2026-12-30T10:00:00.000Z",
      mentionRate: 50,
      citationRate: 25,
      coverage: COVERAGE,
    },
  ],
};

const EMPTY_TREND: AiTrend = {
  days: 7,
  comparison: "no_data",
  current: {
    start: "2026-12-23T10:00:00.000Z",
    end: "2026-12-30T10:00:00.000Z",
    coverage: NO_RUNS,
  },
  previous: {
    start: "2026-12-16T10:00:00.000Z",
    end: "2026-12-23T10:00:00.000Z",
    coverage: NO_RUNS,
  },
  mentions: metric(null, null, null),
  citations: metric(null, null, null),
  engines: [],
  runs: [],
};

function observation(
  id: string,
  runId: string,
  engine: "chatgpt" | "gemini",
): ObservationSummary {
  return {
    id,
    runId,
    promptId: "prompt_1",
    engine,
    excludeFromMetrics: false,
    branded: false,
    status: "completed",
    collectedAt: "2026-12-30T10:00:00.000Z",
    error: null,
    prompt: "best kids clothing store",
    topic: "General",
    hasAnswer: 1,
    citationCount: 1,
  };
}

function ownMatch(observationId: string, mentioned: boolean): MatchSummary {
  return {
    id: `match_${observationId}`,
    observationId,
    name: "Kids Shop",
    domain: "shop.example",
    own: true,
    mentioned,
    cited: mentioned,
    firstMention: mentioned ? 0 : null,
  };
}

function source(observationId: string, domain: string): RunSourceRow {
  return {
    observationId,
    url: `https://${domain}/page`,
    domain,
    title: null,
  };
}

const OBSERVATION_SUMMARIES = {
  observations: [
    observation("obs_prev_chatgpt", "run_prev", "chatgpt"),
    observation("obs_prev_gemini", "run_prev", "gemini"),
    observation("obs_latest_chatgpt", "run_latest", "chatgpt"),
    observation("obs_latest_gemini", "run_latest", "gemini"),
  ],
  matches: [
    ownMatch("obs_prev_chatgpt", true),
    ownMatch("obs_prev_gemini", false),
    ownMatch("obs_latest_chatgpt", true),
    ownMatch("obs_latest_gemini", false),
  ],
};

const RUN_SOURCES = [
  source("obs_prev_chatgpt", "docs.example.org"),
  source("obs_prev_chatgpt", "guide.example.net"),
  source("obs_prev_chatgpt", "shop.example"),
  source("obs_prev_gemini", "competitor.io"),
  source("obs_latest_chatgpt", "shop.example"),
  source("obs_latest_gemini", "competitor.io"),
];

async function runSummary(input: unknown) {
  const agent = createAgentTools("selected", []);
  const action = agent.actions.get("visibility_summary");
  if (!action) throw new Error("Missing visibility_summary action");
  const item: Activity = { title: action.title };
  const output = await action.run(
    input,
    makeToolContext({ userId: "user", role: "member" }),
    item,
  );
  return { agent, item, output };
}

describe("visibility_summary", () => {
  beforeEach(() => {
    vi.mocked(loadAiTrend).mockReset();
    vi.mocked(getObservationSummaries).mockReset();
    vi.mocked(getRunSources).mockReset();
  });

  it("summarizes per-engine visibility, the overall trend and citations to win back", async () => {
    vi.mocked(loadAiTrend).mockResolvedValueOnce(VISIBILITY_TREND);
    vi.mocked(getObservationSummaries).mockResolvedValueOnce(
      OBSERVATION_SUMMARIES,
    );
    vi.mocked(getRunSources).mockResolvedValueOnce(RUN_SOURCES);

    const { item, output } = await runSummary({ limit: 1 });

    expect(loadAiTrend).toHaveBeenCalledWith({
      projectId: "selected",
      days: 7,
    });
    expect(getObservationSummaries).toHaveBeenCalledWith([
      "run_prev",
      "run_latest",
    ]);
    expect(getRunSources).toHaveBeenCalledWith(["run_prev", "run_latest"]);
    expect(output.text).toContain("AI visibility for the last 7 days");
    expect(output.text).toContain(
      "Mention rate: 50.0% (previous 25.0%, +25.0 pts)",
    );
    expect(output.text).toContain(
      "Citation rate: 25.0% (previous 0.0%, +25.0 pts)",
    );
    // The engine scores come from the latest run's answers and cited sources.
    expect(output.text).toContain(
      "ChatGPT (litescrape): 100% mention rate, 1 cited domain across 1 answer, 7-day mention trend +50.0 pts",
    );
    expect(output.text).toContain(
      "Gemini (litescrape): 0% mention rate, 1 cited domain across 1 answer, 7-day mention trend -50.0 pts",
    );
    // Only the domains the previous check cited and the latest dropped.
    expect(output.text).toContain(
      "Citations to win back: 2 domains the previous check cited and the latest dropped.",
    );
    expect(output.text).toContain(
      "1. docs.example.org — lost on ChatGPT (litescrape)",
    );
    expect(output.text).toContain("Showing the top 1 of 2.");
    expect(output.text).not.toContain("guide.example.net");
    expect(item).not.toHaveProperty("failed");
    expect(item.url).toContain("/p/selected/ai-visibility");
    const structured = z
      .object({
        days: z.number(),
        comparison: z.string(),
        engines: z.array(
          z.object({
            engine: z.string(),
            provider: z.string().nullable(),
            score: z.number(),
            citedDomainCount: z.number(),
          }),
        ),
        winback: z.object({
          total: z.number(),
          opportunities: z.array(z.object({ domain: z.string() })),
        }),
      })
      .parse(JSON.parse(output.text.split("\n").at(-1) ?? ""));
    expect(structured).toMatchObject({ days: 7, comparison: "comparable" });
    expect(structured.engines).toEqual([
      expect.objectContaining({
        engine: "chatgpt",
        provider: "litescrape",
        score: 100,
        citedDomainCount: 1,
      }),
      expect.objectContaining({
        engine: "gemini",
        provider: "litescrape",
        score: 0,
        citedDomainCount: 1,
      }),
    ]);
    expect(structured.winback).toMatchObject({ total: 2 });
    expect(structured.winback.opportunities.map((o) => o.domain)).toEqual([
      "docs.example.org",
    ]);
  });

  it("reports a project with no visibility data yet without failing", async () => {
    vi.mocked(loadAiTrend).mockResolvedValueOnce(EMPTY_TREND);

    const { item, output } = await runSummary({});

    expect(output.text).toContain("No AI visibility data yet");
    expect(output.text).not.toContain("win back");
    expect(getObservationSummaries).not.toHaveBeenCalled();
    expect(getRunSources).not.toHaveBeenCalled();
    expect(item).not.toHaveProperty("failed");
    expect(item).not.toHaveProperty("url");
  });

  it("keeps a service failure in the tool result instead of throwing", async () => {
    vi.mocked(loadAiTrend).mockRejectedValueOnce(
      new AppError(
        "UPSTREAM_UNAVAILABLE",
        "AI visibility data is unavailable right now.",
      ),
    );

    const { item, output } = await runSummary({});

    expect(item).toHaveProperty("failed", true);
    expect(output.text).toContain(
      "AI visibility data is unavailable right now.",
    );
    expect(getObservationSummaries).not.toHaveBeenCalled();
  });

  it("is registered with the other action-plan tools and keeps projectId out of its schema", async () => {
    const { tools, actions } = createAgentTools("selected", []);

    expect(actions.has("visibility_summary")).toBe(true);
    const schema = asSchema(tools.visibility_summary.inputSchema);
    expect((await schema.jsonSchema).properties).not.toHaveProperty(
      "projectId",
    );
  });
});
