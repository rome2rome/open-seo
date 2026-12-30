import {
  getObservationSummaries,
  getRunSources,
} from "@/server/features/ai-visibility/repositories/aiVisibilityResultRepository";
import { loadAiTrend } from "@/server/features/ai-visibility/services/aiVisibilityTrend";
import {
  citationWinback,
  type WinbackCitation,
  type WinbackRun,
} from "@/server/features/ai-visibility/services/aiVisibilityWinback";
import { AI_ENGINE_LABELS, type AiTrend } from "@/shared/ai-visibility";
import { metricDelta, plural, sign, type Delta } from "./weeklyReportFormat";

const AI_TREND_DAYS = 7;
// One slot per engine in the shared engine schema, so no engine is dropped.
const ENGINE_SLOTS = 8;
const WINBACK_NAMES = 3;

type EngineSlotIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
type EngineSlots = {
  [K in EngineSlotIndex as `aiEngine${K}${"Name" | "Gain" | "Drop"}`]: string;
};

/** AI Visibility section: the week's mention and citation trend overall and
 *  per engine, plus a win-back note when the latest run lost citations. */
export type WeeklyReportAiVisibilityProps = {
  aiVisibilityMentions: string;
  aiVisibilityMentionsUp: string;
  aiVisibilityMentionsDown: string;
  aiVisibilityCitations: string;
  aiVisibilityCitationsUp: string;
  aiVisibilityCitationsDown: string;
  aiVisibilityWinback: string;
} & EngineSlots;

type TrendRun = AiTrend["runs"][number];
type RunObservation = Awaited<
  ReturnType<typeof getObservationSummaries>
>["observations"][number];
type RunMatch = Awaited<
  ReturnType<typeof getObservationSummaries>
>["matches"][number];
type RunSource = Awaited<ReturnType<typeof getRunSources>>[number];

/** The trend as flat Loops event properties. Every field is "" when the
 *  project tracks no prompts or the visibility source fails, so the section is
 *  omitted instead of breaking the report. */
export async function loadAiVisibilityProps(
  projectId: string,
): Promise<WeeklyReportAiVisibilityProps> {
  try {
    const trend = await loadAiTrend({ projectId, days: AI_TREND_DAYS });
    if (trend.comparison === "no_data" || trend.mentions.current === null)
      return emptyProps();
    const mentions = changeDelta(trend.mentions.change);
    const citations = changeDelta(trend.citations.change);
    return {
      aiVisibilityMentions: rateText(trend.mentions.current),
      aiVisibilityMentionsUp: mentions.up,
      aiVisibilityMentionsDown: mentions.down,
      aiVisibilityCitations: rateText(trend.citations.current),
      aiVisibilityCitationsUp: citations.up,
      aiVisibilityCitationsDown: citations.down,
      aiVisibilityWinback: await winbackNote(projectId, trend),
      ...packEngineSlots(trend.engines),
    };
  } catch (error) {
    console.error("[weekly-report] AI visibility section failed", {
      projectId,
      error,
    });
    return emptyProps();
  }
}

function emptyProps(): WeeklyReportAiVisibilityProps {
  return {
    aiVisibilityMentions: "",
    aiVisibilityMentionsUp: "",
    aiVisibilityMentionsDown: "",
    aiVisibilityCitations: "",
    aiVisibilityCitationsUp: "",
    aiVisibilityCitationsDown: "",
    aiVisibilityWinback: "",
    ...packEngineSlots([]),
  };
}

function rateText(value: number | null) {
  return value === null ? "" : `${value.toFixed(1)}%`;
}

/** Percentage-point change, or empty on both sides when the periods aren't
 *  comparable (`change` is null then). */
function changeDelta(change: number | null): Delta {
  if (change === null) return { up: "", down: "" };
  if (change === 0) return metricDelta(0, "No change");
  return metricDelta(
    change,
    `${sign(change)}${Math.abs(change).toFixed(1)} pts`,
  );
}

function engineSlot(item: AiTrend["engines"][number] | undefined) {
  if (!item) return { name: "", gain: "", drop: "" };
  const rate = rateText(item.mentions.current);
  const change = item.mentions.change;
  let text = rate;
  if (change === 0) text = `${rate} (No change)`;
  else if (change !== null)
    text = `${rate} (${sign(change)}${Math.abs(change).toFixed(1)} pts)`;
  const falling = change !== null && change < 0;
  return {
    name: AI_ENGINE_LABELS[item.engine],
    gain: falling ? "" : text,
    drop: falling ? text : "",
  };
}

function packEngineSlots(items: AiTrend["engines"]): EngineSlots {
  const [e1, e2, e3, e4, e5, e6, e7, e8] = Array.from(
    { length: ENGINE_SLOTS },
    (_, index) => engineSlot(items[index]),
  );
  return {
    aiEngine1Name: e1.name,
    aiEngine1Gain: e1.gain,
    aiEngine1Drop: e1.drop,
    aiEngine2Name: e2.name,
    aiEngine2Gain: e2.gain,
    aiEngine2Drop: e2.drop,
    aiEngine3Name: e3.name,
    aiEngine3Gain: e3.gain,
    aiEngine3Drop: e3.drop,
    aiEngine4Name: e4.name,
    aiEngine4Gain: e4.gain,
    aiEngine4Drop: e4.drop,
    aiEngine5Name: e5.name,
    aiEngine5Gain: e5.gain,
    aiEngine5Drop: e5.drop,
    aiEngine6Name: e6.name,
    aiEngine6Gain: e6.gain,
    aiEngine6Drop: e6.drop,
    aiEngine7Name: e7.name,
    aiEngine7Gain: e7.gain,
    aiEngine7Drop: e7.drop,
    aiEngine8Name: e8.name,
    aiEngine8Gain: e8.gain,
    aiEngine8Drop: e8.drop,
  };
}

/** Citations the previous finished run had that the latest one lost, e.g.
 *  "1 citation lost: docs.example.org". Empty until two runs exist or when
 *  the source read fails. */
async function winbackNote(projectId: string, trend: AiTrend) {
  const [previous, latest] = trend.runs.slice(-2);
  if (!previous || !latest) return "";
  try {
    const runIds = [previous.runId, latest.runId];
    const [{ observations, matches }, sources] = await Promise.all([
      getObservationSummaries(runIds),
      getRunSources(runIds),
    ]);
    const { overall } = citationWinback(
      winbackRun(previous, observations, matches, sources),
      winbackRun(latest, observations, matches, sources),
    );
    return formatWinback(overall);
  } catch (error) {
    console.error("[weekly-report] win-back note failed", { projectId, error });
    return "";
  }
}

/** One run in the win-back comparison shape, from the stored answers and
 *  cited sources. */
function winbackRun(
  run: TrendRun,
  observations: readonly RunObservation[],
  matches: readonly RunMatch[],
  sources: readonly RunSource[],
): WinbackRun {
  const runObservations = observations.filter((row) => row.runId === run.runId);
  const mentionedOwn = new Set(
    matches
      .filter((match) => match.own && match.mentioned)
      .map((match) => match.observationId),
  );
  const engines = new Map<
    string,
    { engine: string; mentioned: boolean; citedDomains: string[] }
  >();
  for (const observation of runObservations) {
    const entry = engines.get(observation.engine) ?? {
      engine: observation.engine,
      mentioned: false,
      citedDomains: [],
    };
    if (mentionedOwn.has(observation.id)) entry.mentioned = true;
    engines.set(observation.engine, entry);
  }
  const engineByObservation = new Map(
    runObservations.map((row) => [row.id, row.engine]),
  );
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

function formatWinback(overall: readonly WinbackCitation[]) {
  if (overall.length === 0) return "";
  const names = overall.slice(0, WINBACK_NAMES).map((lost) => lost.domain);
  const hidden = overall.length - names.length;
  const list =
    hidden > 0 ? `${names.join(", ")}, +${hidden} more` : names.join(", ");
  return `${plural(overall.length, "citation")} lost: ${list}`;
}
