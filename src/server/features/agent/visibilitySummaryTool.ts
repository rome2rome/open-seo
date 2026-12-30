/**
 * AI visibility summary agent tool (SearchAtlas Atlas Agent / NEXT model).
 *
 * Answers "how do we show up in AI answers?" from the project's own saved
 * checks: per-engine mention rate, cited domains and provider from the latest
 * finished run, the overall mention and citation trend against the previous
 * period (`loadAiTrend`), and the citations the run before cited and the latest
 * dropped (`citationWinback`). Everything reuses the committed AI visibility
 * services; this file only shapes them for chat.
 *
 * Agent-only wrapper, so the current project is implicit and no ID comes from
 * the model. Reads saved results only and spends no credits.
 */
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { Activity } from "@/types/schemas/agent";
import {
  getObservationSummaries,
  getRunSources,
} from "@/server/features/ai-visibility/repositories/aiVisibilityResultRepository";
import { loadAiTrend } from "@/server/features/ai-visibility/services/aiVisibilityTrend";
import {
  citationWinback,
  engineLabel,
  summarizeEngineMatrix,
  type CitationWinback,
  type EngineMatrixRow,
  type WinbackCitation,
  type WinbackRun,
} from "@/server/features/ai-visibility/services/aiVisibilityWinback";
import type { ToolContext } from "@/server/mcp/context";
import { buildDashboardUrl } from "@/server/mcp/urls";
import type {
  AiTrend,
  AiTrendComparison,
  AiTrendMetric,
} from "@/shared/ai-visibility";
import { failureText, type ActionPlanTool } from "./actionPlanSupport";

/** Same window as the weekly report's AI visibility section. */
const AI_TREND_DAYS = 7;
const DEFAULT_WINBACK_LIMIT = 5;
const MAX_WINBACK_LIMIT = 25;
const UNEXPECTED_VISIBILITY_FAILURE =
  "The AI visibility summary couldn't be loaded. Do not retry this call automatically.";

const visibilitySummaryInput = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_WINBACK_LIMIT)
    .optional()
    .describe(
      `How many citation win-back opportunities to list (default ${DEFAULT_WINBACK_LIMIT}, max ${MAX_WINBACK_LIMIT}).`,
    ),
});

type ObservationSummary = Awaited<
  ReturnType<typeof getObservationSummaries>
>["observations"][number];
type MatchSummary = Awaited<
  ReturnType<typeof getObservationSummaries>
>["matches"][number];
type RunSource = Awaited<ReturnType<typeof getRunSources>>[number];
type TrendRunPoint = AiTrend["runs"][number];

interface EngineCitations {
  engine: string;
  mentioned: boolean;
  citedDomains: string[];
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function rateText(value: number): string {
  return `${value.toFixed(1)}%`;
}

/** Percentage-point change, as shown next to a period rate. */
function deltaText(change: number): string {
  if (change === 0) return "no change";
  return `${change > 0 ? "+" : "-"}${Math.abs(change).toFixed(1)} pts`;
}

function comparisonText(comparison: AiTrendComparison): string {
  switch (comparison) {
    case "comparable":
      return "comparable";
    case "no_previous":
      return "no previous period to compare with";
    case "incomplete":
      return "under 90% coverage in one period, so changes are hidden";
    case "scope_changed":
      return "prompts, engines, market or brand changed between periods, so changes are hidden";
    default:
      return "no current data";
  }
}

function trendLine(label: string, metric: AiTrendMetric): string {
  if (metric.current === null) return `- ${label}: no answered prompts yet`;
  const base = `- ${label}: ${rateText(metric.current)}`;
  if (metric.previous === null) {
    return `${base} (no previous period to compare)`;
  }
  if (metric.change === null) {
    return `${base} (previous ${rateText(metric.previous)}, change hidden)`;
  }
  return `${base} (previous ${rateText(metric.previous)}, ${deltaText(metric.change)})`;
}

function engineLines(trend: AiTrend, engines: EngineMatrixRow[]): string[] {
  return engines.map((row) => {
    const change =
      trend.engines.find((item) => item.engine === row.engine)?.mentions
        .change ?? null;
    const trendPart =
      change === null
        ? ""
        : `, ${trend.days}-day mention trend ${deltaText(change)}`;
    const provider = row.provider ?? "provider unknown";
    return `- ${row.label} (${provider}): ${row.score}% mention rate, ${plural(row.citedDomainCount, "cited domain")} across ${plural(row.answers, "answer")}${trendPart}`;
  });
}

function winbackLines(
  lost: WinbackCitation[],
  hasPrevious: boolean,
  shown: WinbackCitation[],
): string[] {
  if (lost.length === 0) {
    return [
      hasPrevious
        ? "Citations to win back: none. The latest check dropped no domain the previous check cited."
        : "Citations to win back: none yet. Only one finished check exists, so there is no previous check to compare with.",
    ];
  }
  const lines = [
    `Citations to win back: ${plural(lost.length, "domain")} the previous check cited and the latest dropped.`,
    ...shown.map((citation, index) => {
      const engines = citation.engines
        .map(
          (ref) =>
            `${engineLabel(ref.engine)}${ref.provider ? ` (${ref.provider})` : ""}`,
        )
        .join(", ");
      return `${index + 1}. ${citation.domain} — lost on ${engines}`;
    }),
  ];
  if (shown.length < lost.length) {
    lines.push(
      `Showing the top ${shown.length} of ${lost.length}. Pass a higher limit to see more.`,
    );
  }
  return lines;
}

function emptyText(trend: AiTrend): string {
  if (trend.runs.length === 0) {
    return "No AI visibility data yet: this project has no prompts or finished AI answer checks. Set up AI visibility prompts and run a check to start tracking your brand in AI answers.";
  }
  return `No AI visibility data yet for the last ${trend.days} days: the last finished check is older than that. Run a new AI visibility check to refresh the summary.`;
}

/**
 * One run in the win-back comparison shape, from its stored answers and cited
 * sources, scoped to measured neutral prompts like the trend.
 */
function winbackRun(
  run: TrendRunPoint,
  observations: readonly ObservationSummary[],
  matches: readonly MatchSummary[],
  sources: readonly RunSource[],
): WinbackRun {
  const rows = observations.filter(
    (row) => row.runId === run.runId && !row.excludeFromMetrics && !row.branded,
  );
  const mentionedOwn = new Set(
    matches
      .filter((match) => match.own && match.mentioned)
      .map((match) => match.observationId),
  );
  const engines = new Map<string, EngineCitations>();
  for (const row of rows) {
    const entry = engines.get(row.engine) ?? {
      engine: row.engine,
      mentioned: false,
      citedDomains: [],
    };
    if (mentionedOwn.has(row.id)) entry.mentioned = true;
    engines.set(row.engine, entry);
  }
  const engineByObservation = new Map(rows.map((row) => [row.id, row.engine]));
  for (const source of sources) {
    const engine = engineByObservation.get(source.observationId);
    if (!engine) continue;
    engines.get(engine)?.citedDomains.push(source.domain);
  }
  return {
    runId: run.runId,
    createdAt: run.createdAt,
    engines: [...engines.values()],
  };
}

export function createVisibilitySummaryTool(projectId: string) {
  const tools: ToolSet = {};
  const actions = new Map<string, ActionPlanTool>();

  tools.visibility_summary = tool({
    description:
      "Summarize this project's AI visibility from its saved prompt checks: the latest mention rate, cited-domain count and provider per AI engine (ChatGPT, Gemini, Google AI Overviews, AI Mode, Naver, Brave), the overall mention and citation trend against the previous period, and the websites AI answers cited before and stopped citing (win-back opportunities). Uses no credits. Call it for questions about how the brand appears in AI answers.",
    inputSchema: visibilitySummaryInput,
    deferLoading: true,
  });
  actions.set("visibility_summary", {
    title: "AI visibility summary",
    async run(input: unknown, context: ToolContext, item: Activity) {
      try {
        const { limit = DEFAULT_WINBACK_LIMIT } =
          visibilitySummaryInput.parse(input);
        const trend = await loadAiTrend({ projectId, days: AI_TREND_DAYS });
        const latestPoint = trend.runs.at(-1);
        if (!latestPoint || trend.comparison === "no_data") {
          return { text: emptyText(trend), images: [] };
        }
        const previousPoint = trend.runs.at(-2);
        const runIds = [previousPoint?.runId, latestPoint.runId].filter(
          (id): id is string => id !== undefined,
        );
        const [{ observations, matches }, sources] = await Promise.all([
          getObservationSummaries(runIds),
          getRunSources(runIds),
        ]);
        const latest = winbackRun(latestPoint, observations, matches, sources);
        const engines = summarizeEngineMatrix(latest).engines;
        const winback: CitationWinback = previousPoint
          ? citationWinback(
              winbackRun(previousPoint, observations, matches, sources),
              latest,
            )
          : { overall: [], byEngine: [] };
        item.url = buildDashboardUrl(
          context.auth.baseUrl,
          `/p/${projectId}/ai-visibility`,
        );
        const shown = winback.overall.slice(0, limit);
        const structured = JSON.stringify({
          days: trend.days,
          comparison: trend.comparison,
          mentions: trend.mentions,
          citations: trend.citations,
          latestRun: {
            runId: latestPoint.runId,
            createdAt: latestPoint.createdAt,
          },
          engines,
          winback: { total: winback.overall.length, opportunities: shown },
        });
        const lines = [
          `AI visibility for the last ${trend.days} days vs the ${trend.days} days before (${comparisonText(trend.comparison)}):`,
          trendLine("Mention rate", trend.mentions),
          trendLine("Citation rate", trend.citations),
          `Latest check ${latestPoint.runId} (${latestPoint.createdAt}):`,
          ...engineLines(trend, engines),
          ...winbackLines(winback.overall, Boolean(previousPoint), shown),
          structured,
        ];
        return { text: lines.join("\n"), images: [] };
      } catch (error) {
        item.failed = true;
        return {
          text: failureText(error, UNEXPECTED_VISIBILITY_FAILURE),
          images: [],
        };
      }
    },
  });

  return { tools, actions };
}
