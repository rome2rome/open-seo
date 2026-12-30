import { meterProviderCalls } from "@/server/billing/search";
import {
  SCRAPPA_LLM_ENGINES,
  fetchScrappaLlmMulti,
  isCountryUnsupported,
  type ScrappaLlmEngine,
  type ScrappaMultiResult,
} from "@/server/lib/scrappa/llmAnswers";
import { SCRAPPA_USD_PER_CALL } from "@/server/lib/scrappa/pricing";
import { AppError } from "@/server/lib/errors";
import type { AiEngine } from "@/shared/ai-visibility";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import {
  markdownToText,
  type AiCitation,
  type ParsedAiAnswer,
} from "./aiEvidence";
import type { AiSearchProvider, Answer } from "./search";

/**
 * Scrappa's llm-answers/multi engine matrix. The four app engines overlap
 * LiteScrape; Naver and Brave are Scrappa-only extras. Claude and Perplexity
 * are not served (they stay on the DataForSEO model API).
 */
export const SCRAPPA_AI_ENGINES = SCRAPPA_LLM_ENGINES;

export function scrappaServesEngine(
  engine: AiEngine | ScrappaLlmEngine,
): engine is ScrappaLlmEngine {
  return (SCRAPPA_LLM_ENGINES as readonly string[]).includes(engine);
}

const emptyAnswer: ParsedAiAnswer = {
  answerMarkdown: null,
  answerText: "",
  citations: [],
  collectedAt: null,
};

/**
 * Normalize one Scrappa engine result into the app's ParsedAiAnswer. A failed
 * entry (country_unsupported) has no answer; an engine that gave no text is a
 * readable empty answer, like the other providers.
 */
export function parseScrappaAnswer(
  result: ScrappaMultiResult,
): ParsedAiAnswer | null {
  if (!result.success) return null;
  const { text, sources } = result.answer;
  if (!text.trim()) return emptyAnswer;
  const citations: AiCitation[] = sources.map((source, index) => ({
    url: source.url,
    domain: source.domain,
    title: source.title,
    position: index + 1,
  }));
  return {
    answerMarkdown: text,
    answerText: markdownToText(text),
    citations,
    collectedAt: null,
  };
}

function answerFor(result: ScrappaMultiResult | undefined): Answer {
  if (!result) {
    return {
      status: "failed",
      kind: "invalid_response",
      code: "INTERNAL_ERROR",
      retryable: false,
    };
  }
  if (!result.success) {
    if (isCountryUnsupported(result)) {
      return {
        status: "failed",
        kind: "request",
        code: "VALIDATION_ERROR",
        retryable: false,
        charged: false,
        providerCode: result.errorType ?? "country_unsupported",
      };
    }
    return {
      status: "failed",
      kind: "task_failed",
      code: "UPSTREAM_UNAVAILABLE",
      retryable: true,
      charged: false,
      ...(result.errorType ? { providerCode: result.errorType } : {}),
    };
  }
  const answer = parseScrappaAnswer(result);
  if (!answer) {
    return {
      status: "failed",
      kind: "invalid_response",
      code: "INTERNAL_ERROR",
      retryable: false,
    };
  }
  return { status: "completed", answer, costUsd: SCRAPPA_USD_PER_CALL };
}

interface PromptGroup {
  engines: Set<ScrappaLlmEngine>;
  indexes: number[];
}

/**
 * Scrappa AI visibility: live answers only, one `llm-answers/multi` call per
 * prompt across every requested engine (one credit per billed engine). A
 * country_unsupported engine fails its own task unbilled.
 */
export const scrappa: AiSearchProvider = {
  async live(customer, market, tasks, research) {
    const results: (PromiseSettledResult<Answer> | undefined)[] = Array.from({
      length: tasks.length,
    });
    const groups = new Map<string, PromptGroup>();
    for (const [index, task] of tasks.entries()) {
      if (!scrappaServesEngine(task.engine)) {
        results[index] = {
          status: "rejected",
          reason: new AppError(
            "VALIDATION_ERROR",
            `Scrappa cannot collect ${task.engine}`,
          ),
        };
        continue;
      }
      const group = groups.get(task.prompt) ?? {
        engines: new Set<ScrappaLlmEngine>(),
        indexes: [],
      };
      group.engines.add(task.engine);
      group.indexes.push(index);
      groups.set(task.prompt, group);
    }
    const entries = [...groups.entries()];
    if (!entries.length) {
      return results as PromiseSettledResult<Answer>[];
    }

    const settled = await meterProviderCalls<
      Map<ScrappaLlmEngine, ScrappaMultiResult>
    >(
      research ?? {
        customer,
        provider: "scrappa",
        creditFeature: "ai_prompt_responses",
      },
      entries.map(([prompt, group]) => {
        const engines = [...group.engines];
        return {
          // Conservatively one credit per engine; only billed engines settle.
          estimatedUsd: engines.length * SCRAPPA_USD_PER_CALL,
          execute: async () => {
            const { data, billing } = await fetchScrappaLlmMulti({
              prompt,
              engines,
              country: getIsoCountryCode(market.locationCode),
              language: market.languageCode,
              ...(research
                ? { timeoutMs: Math.max(1, research.deadline - Date.now()) }
                : {}),
            });
            return {
              data: new Map(data.map((result) => [result.engine, result])),
              billing,
            };
          },
        };
      }),
    );

    for (const [entryIndex, settledGroup] of settled.entries()) {
      const [, group] = entries[entryIndex]!;
      const { indexes } = group;
      if (settledGroup.status === "rejected") {
        for (const taskIndex of indexes) {
          results[taskIndex] = {
            status: "rejected",
            reason: settledGroup.reason,
          };
        }
        continue;
      }
      const byEngine = settledGroup.value;
      for (const taskIndex of indexes) {
        const task = tasks[taskIndex]!;
        const engine = task.engine as ScrappaLlmEngine;
        results[taskIndex] = {
          status: "fulfilled",
          value: answerFor(byEngine.get(engine)),
        };
      }
    }
    return results as PromiseSettledResult<Answer>[];
  },
  submit() {
    return Promise.reject(
      new AppError(
        "INTERNAL_ERROR",
        "Scrappa AI visibility serves live runs only.",
      ),
    );
  },
  poll() {
    return Promise.reject(
      new AppError(
        "INTERNAL_ERROR",
        "Scrappa AI visibility serves live runs only.",
      ),
    );
  },
};
