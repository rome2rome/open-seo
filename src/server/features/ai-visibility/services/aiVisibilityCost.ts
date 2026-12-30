import type { SearchProvider } from "../providers/search";
import { AiVisibilityRepository as repo } from "../repositories/AiVisibilityRepository";
import { AiVisibilityError } from "./aiVisibilityErrors";
import { aiScope } from "./aiVisibilityConfiguration";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import {
  aiEngineIsScrappaOnly,
  aiEngineUsesModelApi,
  aiRunIsQueued,
  AI_ENGINE_LABELS,
  AI_LIVE_RECORD_COST_USD,
  AI_RECORD_COST_USD,
  type AiCostEstimate,
  type AiEngine,
} from "@/shared/ai-visibility";
import { cloroAiUsd } from "@/server/lib/cloro/pricing";
import {
  getFeatureFlagNumber,
  hasFlagshipBinding,
  NumericFeatureFlag,
} from "@/server/lib/featureFlags";
import { llmResponseUsd } from "@/server/lib/dataforseo/pricing";
import {
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
  creditsForProviderUsd,
} from "@/shared/billing";
import { sha256Hex } from "@/server/lib/audit/ids";
import {
  getLanguageCode,
  isSupportedLocationCode,
} from "@/shared/keyword-locations";
import {
  MAX_TASKS_PER_POST,
  scheduledChecksPerMonth,
} from "@/shared/rank-tracking";
import type { EstimateAiCostInput } from "@/types/schemas/ai-visibility";
import { projectPatch } from "./aiVisibilityMutation";
import {
  hasCloroAccess,
  hasDataforseoAccess,
  hasLitescrapeAccess,
  hasScrappaAccess,
  scrappaLlmAnswersEnabled,
} from "@/server/lib/provider-access";
import { litescrapeServesEngine } from "../providers/litescrape";
import { scrappaServesEngine } from "../providers/scrappa";
import { SCRAPPA_USD_PER_CALL } from "@/server/lib/scrappa/pricing";
import { LITESCRAPE_USD_PER_REQUEST } from "@/server/lib/litescrape/pricing";

type Mode = "live" | "queued";

type Market = { projectId: string; locationCode: number; languageCode: string };

async function cloroPercent(
  engines: AiEngine[],
  { locationCode, languageCode }: Market,
  mode: Mode,
) {
  // Cloro accepts a language override only for Google Search and AI Mode.
  if (
    engines.every(aiEngineUsesModelApi) ||
    engines.some(aiEngineIsScrappaOnly) ||
    !isSupportedLocationCode(locationCode) ||
    ((engines.includes("chatgpt") || engines.includes("gemini")) &&
      getLanguageCode(locationCode) !== languageCode) ||
    !(await hasCloroAccess())
  )
    return 0;
  if (!(await hasFlagshipBinding())) {
    const provider = await getOptionalEnvValue("AI_VISIBILITY_PROVIDER");
    return provider?.trim().toLowerCase() === "cloro" ? 100 : 0;
  }
  const flag =
    mode === "live"
      ? NumericFeatureFlag.CloroAiLiveTrafficPercent
      : NumericFeatureFlag.CloroAiScheduledTrafficPercent;
  return Math.min(100, Math.max(0, await getFeatureFlagNumber(flag, 0)));
}

/**
 * LiteScrape answers live runs for the four engines it serves. Queued
 * (scheduled) runs stay on DataForSEO or Cloro: a queued provider has to store
 * a polling task, and the LiteScrape adapter is live-only.
 */
async function litescrapeEnabled(
  engines: AiEngine[],
  { locationCode }: Market,
  mode: Mode,
): Promise<boolean> {
  if (mode !== "live") return false;
  if (!engines.every(litescrapeServesEngine)) return false;
  if (!isSupportedLocationCode(locationCode)) return false;
  if (!(await hasLitescrapeAccess())) return false;
  const provider = await getOptionalEnvValue("AI_VISIBILITY_PROVIDER");
  return provider?.trim().toLowerCase() === "litescrape";
}

/**
 * Scrappa's llm-answers serves the four LiteScrape engines plus Naver and
 * Brave. Naver and Brave have no other provider, so a Scrappa key is their
 * fallback; AI_VISIBILITY_PROVIDER=scrappa opts every served engine in.
 */
async function scrappaEnabled(engines: AiEngine[]): Promise<boolean> {
  const collected = engines.filter((engine) => !aiEngineUsesModelApi(engine));
  if (!collected.length || !collected.every(scrappaServesEngine)) return false;
  if (!(await hasScrappaAccess())) return false;
  return (
    (await scrappaLlmAnswersEnabled()) || collected.some(aiEngineIsScrappaOnly)
  );
}

export async function aiProvider(
  engines: AiEngine[],
  market: Market,
  mode: Mode,
  { scheduledRun = false } = {},
): Promise<SearchProvider> {
  const percent = await cloroPercent(engines, market, mode);
  if (percent === 0) {
    if (await scrappaEnabled(engines)) return "scrappa";
    return (await litescrapeEnabled(engines, market, mode))
      ? "litescrape"
      : "dataforseo";
  }
  if (percent === 100) return "cloro";
  // Nobody approves a price before a scheduled run.
  if (scheduledRun)
    return Math.random() * 100 < percent ? "cloro" : "dataforseo";
  // The preview and start share the same draw until such a run starts.
  const previous = await repo.latestQuotedRunId(market.projectId);
  const hash = await sha256Hex(
    `ai-visibility:live:${previous ?? market.projectId}`,
  );
  const draw = Number.parseInt(hash.slice(0, 8), 16) / 2 ** 32;
  return draw * 100 < percent ? "cloro" : "dataforseo";
}

export function aiAnswerUsd(
  engine: AiEngine,
  mode: Mode,
  provider: SearchProvider,
) {
  if (aiEngineUsesModelApi(engine)) return llmResponseUsd(engine, true);
  if (aiEngineIsScrappaOnly(engine) || provider === "scrappa")
    return SCRAPPA_USD_PER_CALL;
  if (provider === "cloro") return cloroAiUsd(engine, mode);
  if (provider === "litescrape") return LITESCRAPE_USD_PER_REQUEST;
  return mode === "live" ? AI_LIVE_RECORD_COST_USD : AI_RECORD_COST_USD;
}

/** Live and model calls each have one hold. Queued calls round per engine batch. */
export function aiCostForAnswers(
  engines: readonly AiEngine[],
  promptCount: number,
  hosted: boolean,
  mode: Mode,
  provider: SearchProvider = "dataforseo",
) {
  let providerUsd = 0;
  let costCredits = 0;
  for (const engine of engines) {
    const usd = aiAnswerUsd(engine, mode, provider);
    providerUsd += usd * promptCount;
    const batch =
      mode === "queued" && !aiEngineUsesModelApi(engine)
        ? MAX_TASKS_PER_POST
        : 1;
    for (let left = promptCount; left > 0; left -= batch)
      costCredits += creditsForProviderUsd(usd * Math.min(left, batch));
  }
  const providerCostUsd = Math.round(providerUsd * 1e6) / 1e6;
  return {
    providerCostUsd,
    costCredits: hosted ? costCredits : 0,
    costUsd: hosted
      ? costCredits / AUTUMN_SEO_DATA_CREDITS_PER_USD
      : providerCostUsd,
  };
}

export async function estimateCost(
  input: EstimateAiCostInput,
): Promise<AiCostEstimate> {
  const current = await repo.getConfiguration(input.projectId);
  const config = input.patch
    ? (await projectPatch(input.projectId, input.patch, current)).rows
    : current;
  if (!config)
    throw new AiVisibilityError(
      "TRACKER_REQUIRED",
      "Set your project's website and pass proposed prompts, or save tracking before estimating.",
    );
  const scope = aiScope(config, input.promptIds);
  const hosted = await isHostedServerAuthMode();
  const scheduledPercent = await cloroPercent(
    scope.engines,
    config.tracker,
    "queued",
  );
  const observations = scope.prompts.length * scope.engines.length;
  const runNowMode = aiRunIsQueued("manual", observations) ? "queued" : "live";
  const runNowProvider = await aiProvider(
    scope.engines,
    config.tracker,
    runNowMode,
  );
  const scheduledCost = (provider: SearchProvider) =>
    aiCostForAnswers(
      scope.engines,
      scope.prompts.length,
      hosted,
      "queued",
      provider,
    );
  // Recurring checks can use any eligible provider. Compare the full batch
  // quotes, including raw dollars when the rounded customer prices tie.
  let cost = scheduledCost(scheduledPercent === 100 ? "cloro" : "dataforseo");
  if (scheduledPercent > 0 && scheduledPercent < 100) {
    const cloro = scheduledCost("cloro");
    if (
      cloro.costUsd > cost.costUsd ||
      (cloro.costUsd === cost.costUsd &&
        cloro.providerCostUsd > cost.providerCostUsd)
    )
      cost = cloro;
  }
  const runNow = aiCostForAnswers(
    scope.engines,
    scope.prompts.length,
    hosted,
    runNowMode,
    runNowProvider,
  );
  const startsFirstCheck =
    current &&
    !input.promptIds &&
    scope.prompts.length &&
    !(await repo.getLatestScheduledRun(input.projectId));
  const liveEngines = scope.engines.filter(aiEngineUsesModelApi);
  const scheduleInterval =
    input.scheduleInterval ?? current?.tracker.scheduleInterval ?? "weekly";
  const checksPerMonth = scheduledChecksPerMonth(scheduleInterval);
  return {
    promptCount: scope.prompts.length,
    engineCount: scope.engines.length,
    observations,
    ...cost,
    baselineCostUsd: startsFirstCheck ? runNow.costUsd : null,
    runNowCostUsd: runNow.costUsd,
    runNowCostCredits: runNow.costCredits,
    scheduleInterval,
    checksPerMonth,
    monthlyCostUsd: Math.round(cost.costUsd * checksPerMonth * 1e6) / 1e6,
    currency: "USD",
    warnings: [
      hosted
        ? "Credits include the service markup. Provider charges apply even if an answer never arrives."
        : scheduledPercent > 0 || runNowProvider === "cloro"
          ? "Cloro estimates use Enterprise rates. Your plan may differ."
          : "Self-hosted: cost estimates your own DataForSEO account charges. OpenSEO credits are not used.",
      `One fresh answer per prompt and engine. The ${scheduleInterval} estimate assumes ${checksPerMonth} ${checksPerMonth === 1 ? "check" : "checks"} per month.`,
      ...(liveEngines.length
        ? [
            `${liveEngines.map((e) => AI_ENGINE_LABELS[e]).join(" and ")} ${liveEngines.length === 1 ? "uses" : "use"} live API pricing, which costs more per answer.`,
          ]
        : []),
      ...(!(await hasDataforseoAccess())
        ? [
            "DataForSEO is not configured on this server. Setup is available; collection needs an operator to add its API key.",
          ]
        : []),
    ],
  };
}
