import { z } from "zod";
import { getScrappa, scrappaData } from "@/server/lib/scrappa/client";
import { SCRAPPA_USD_PER_CALL } from "@/server/lib/scrappa/pricing";
import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import { AppError } from "@/server/lib/errors";
import { safeHostname, safeHttpUrl } from "@/shared/safe-url";

/**
 * Scrappa's `llm-answers/multi` endpoint answers one prompt across several
 * engines in a single call: one credit per billed engine (`meta.credits_charged`)
 * and a country an engine cannot serve fails only that engine's entry
 * (`country_unsupported`), unbilled.
 *
 * Engines are requested by Scrappa's own names; Naver and Brave exist only
 * here (the app's AiEngine union keeps the original four plus Claude and
 * Perplexity, which Scrappa does not serve).
 */
export const SCRAPPA_LLM_ENGINES = [
  "chatgpt",
  "gemini",
  "google_ai_mode",
  "google_ai_overview",
  "naver",
  "brave",
] as const;

export type ScrappaLlmEngine = (typeof SCRAPPA_LLM_ENGINES)[number];

/** The endpoint accepts at most six engines per call. */
export const SCRAPPA_LLM_ENGINES_PER_CALL = 6;
export const SCRAPPA_COUNTRY_UNSUPPORTED = "country_unsupported";

export interface ScrappaAnswerSource {
  url: string;
  title: string | null;
  domain: string;
  snippet: string | null;
  cited: boolean;
}

export interface ScrappaEngineAnswer {
  engine: ScrappaLlmEngine;
  text: string;
  sources: ScrappaAnswerSource[];
}

export type ScrappaMultiResult =
  | { engine: ScrappaLlmEngine; success: true; answer: ScrappaEngineAnswer }
  | {
      engine: ScrappaLlmEngine;
      success: false;
      errorType: string | null;
      errorMessage: string | null;
    };

export interface ScrappaMultiPayload {
  results: ScrappaMultiResult[];
  creditsCharged: number;
  enginesRequested: number | null;
  billedEngines: number | null;
}

const sourceSchema = z
  .object({
    url: z.string().nullish(),
    title: z.string().nullish(),
    domain: z.string().nullish(),
    attribution: z.string().nullish(),
    snippet: z.string().nullish(),
    cited: z.boolean().nullish(),
  })
  .passthrough();

const answerSchema = z
  .object({
    text: z.string().nullish(),
    length: z.number().nullish(),
  })
  .passthrough();

const resultItemSchema = z
  .object({
    engine: z.enum(SCRAPPA_LLM_ENGINES),
    success: z.boolean().nullish(),
    data: z
      .object({
        engine: z.string().nullish(),
        answer: answerSchema.nullish(),
        sources: z.array(sourceSchema).nullish(),
      })
      .passthrough()
      .nullish(),
    error: z.unknown().nullish(),
    type: z.string().nullish(),
    code: z.string().nullish(),
    message: z.string().nullish(),
  })
  .passthrough();

const metaSchema = z
  .object({
    engines_requested: z.number().nullish(),
    billed_engines: z.number().nullish(),
    credits_charged: z.number().nullish(),
  })
  .passthrough();

function unexpectedResponse() {
  return new AppError(
    "UPSTREAM_UNAVAILABLE",
    "Search data provider returned an unexpected response.",
    { provider: "scrappa" },
  );
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function failureType(item: z.infer<typeof resultItemSchema>): string | null {
  const error = item.error;
  let type: string | null = null;
  let message: string | null = null;
  let rawError: string | null = null;
  if (typeof error === "string") {
    rawError = error;
    message = error;
  } else if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    type = stringOrNull(record.type ?? record.code);
    message = stringOrNull(record.message ?? record.error);
  }
  type ??= stringOrNull(item.type ?? item.code);
  message ??= stringOrNull(item.message);
  const haystack = [type, message, rawError]
    .filter((value): value is string => Boolean(value))
    .join(" ")
    .toLowerCase();
  if (haystack.includes(SCRAPPA_COUNTRY_UNSUPPORTED))
    return SCRAPPA_COUNTRY_UNSUPPORTED;
  return type;
}

function failureMessage(item: z.infer<typeof resultItemSchema>): string | null {
  const error = item.error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    return stringOrNull(record.message ?? record.error);
  }
  return stringOrNull(item.message);
}

function normalizeSources(
  rawSources: z.infer<typeof sourceSchema>[],
): ScrappaAnswerSource[] {
  // ChatGPT and Gemini flag which search results the answer actually cited;
  // Google AI Mode and AI Overviews list only their referenced sources.
  const flagged = rawSources.some((source) => source.cited != null);
  const seen = new Set<string>();
  const sources: ScrappaAnswerSource[] = [];
  for (const source of rawSources) {
    if (flagged && source.cited !== true) continue;
    const safe = safeHttpUrl(source.url);
    if (!safe) continue;
    const parsed = new URL(safe);
    parsed.hash = "";
    const href = safe.includes("#") ? parsed.toString() : safe;
    const domain = safeHostname(href);
    if (!domain || seen.has(href)) continue;
    seen.add(href);
    sources.push({
      url: href,
      title: source.title ?? null,
      domain,
      snippet: source.snippet ? source.snippet : null,
      cited: source.cited === true,
    });
  }
  return sources;
}

function mapResultItem(
  item: z.infer<typeof resultItemSchema>,
): ScrappaMultiResult {
  if (item.success === false || item.data == null) {
    return {
      engine: item.engine,
      success: false,
      errorType: failureType(item),
      errorMessage: failureMessage(item),
    };
  }
  return {
    engine: item.engine,
    success: true,
    answer: {
      engine: item.engine,
      text: item.data.answer?.text ?? "",
      sources: normalizeSources(item.data.sources ?? []),
    },
  };
}

/**
 * Normalize one `llm-answers/multi` response. Extra fields pass through; the
 * billing count is `meta.credits_charged` (falling back to billed engines or
 * successful entries when the API omits it).
 */
export function parseScrappaMulti(json: unknown): ScrappaMultiPayload {
  const data = scrappaData(json);
  const parsedData = z
    .object({ results: z.array(z.unknown()) })
    .passthrough()
    .safeParse(data);
  if (!parsedData.success) throw unexpectedResponse();

  const results = parsedData.data.results.map((raw) => {
    const parsed = resultItemSchema.safeParse(raw);
    if (!parsed.success) throw unexpectedResponse();
    return mapResultItem(parsed.data);
  });

  const record =
    typeof json === "object" && json !== null
      ? (json as Record<string, unknown>)
      : undefined;
  const parsedMeta = metaSchema.safeParse(record?.meta);
  const meta = parsedMeta.success ? parsedMeta.data : null;
  const successful = results.filter((result) => result.success).length;
  const creditsCharged = Math.max(
    0,
    meta?.credits_charged ?? meta?.billed_engines ?? successful,
  );
  return {
    results,
    creditsCharged,
    enginesRequested: meta?.engines_requested ?? null,
    billedEngines: meta?.billed_engines ?? null,
  };
}

export function isCountryUnsupported(result: ScrappaMultiResult): boolean {
  return !result.success && result.errorType === SCRAPPA_COUNTRY_UNSUPPORTED;
}

export async function fetchScrappaLlmMulti(input: {
  prompt: string;
  engines: readonly ScrappaLlmEngine[];
  /** ISO 3166-1 alpha-2 country, e.g. "bg" (sent as `gl`). */
  country: string;
  language?: string;
  locale?: string;
  timezone?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<DataforseoApiResponse<ScrappaMultiResult[]>> {
  const engines = [...new Set(input.engines)];
  if (!engines.length) {
    throw new AppError(
      "VALIDATION_ERROR",
      "At least one engine is required for llm-answers/multi.",
    );
  }
  if (engines.length > SCRAPPA_LLM_ENGINES_PER_CALL) {
    throw new AppError(
      "VALIDATION_ERROR",
      `llm-answers/multi accepts at most ${SCRAPPA_LLM_ENGINES_PER_CALL} engines per call.`,
    );
  }
  const { json } = await getScrappa(
    "/llm-answers/multi",
    {
      prompt: input.prompt,
      engines: engines.join(","),
      gl: input.country.toLowerCase(),
      hl: input.language,
      locale: input.locale,
      timezone: input.timezone,
    },
    { signal: input.signal, timeoutMs: input.timeoutMs },
  );
  const payload = parseScrappaMulti(json);
  return {
    data: payload.results,
    billing: {
      path: ["ai_visibility", "scrappa", "llm_answers", "multi"],
      costUsd: payload.creditsCharged * SCRAPPA_USD_PER_CALL,
    },
  };
}
