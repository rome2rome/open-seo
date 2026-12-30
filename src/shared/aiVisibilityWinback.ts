import { normalizeHost, visibilityScore } from "./brandScoring";

/** Engines in the provider matrix, including Scrappa-only extras. */
export type WinbackEngine =
  | "chatgpt"
  | "gemini"
  | "google_ai_overview"
  | "google_ai_mode"
  | "naver"
  | "brave";

export type WinbackProvider = "litescrape" | "scrappa" | "dataforseo";

export interface EngineProviderInfo {
  engine: WinbackEngine;
  label: string;
  /** The provider used by default. */
  provider: WinbackProvider;
  /** Every provider in the matrix that can serve this engine. */
  providers: readonly WinbackProvider[];
}

/**
 * The provider matrix for AI visibility: LiteScrape is the default for the
 * four app engines, Scrappa can serve all six when opted in, and Naver and
 * Brave are Scrappa-only. Claude and Perplexity stay on the DataForSEO model
 * API and are not part of the Scrappa matrix.
 */
export const AI_VISIBILITY_ENGINE_MATRIX = [
  {
    engine: "chatgpt",
    label: "ChatGPT",
    provider: "litescrape",
    providers: ["litescrape", "scrappa"],
  },
  {
    engine: "gemini",
    label: "Gemini",
    provider: "litescrape",
    providers: ["litescrape", "scrappa"],
  },
  {
    engine: "google_ai_mode",
    label: "Google AI Mode",
    provider: "litescrape",
    providers: ["litescrape", "scrappa"],
  },
  {
    engine: "google_ai_overview",
    label: "Google AI Overviews",
    provider: "litescrape",
    providers: ["litescrape", "scrappa"],
  },
  {
    engine: "naver",
    label: "Naver",
    provider: "scrappa",
    providers: ["scrappa"],
  },
  {
    engine: "brave",
    label: "Brave",
    provider: "scrappa",
    providers: ["scrappa"],
  },
] as const satisfies readonly EngineProviderInfo[];

const MATRIX_BY_ENGINE: ReadonlyMap<string, EngineProviderInfo> = new Map(
  AI_VISIBILITY_ENGINE_MATRIX.map((row) => [row.engine, row]),
);

const EXTRA_LABELS: Record<string, string> = {
  claude: "Claude",
  perplexity: "Perplexity",
};

export interface WinbackOptions {
  /** Whether AI_VISIBILITY_PROVIDER routes served engines through Scrappa. */
  scrappaEnabled?: boolean;
}

/** Which provider serves an engine, or null when the matrix has no entry. */
export function engineProvider(
  engine: string,
  { scrappaEnabled = false }: WinbackOptions = {},
): WinbackProvider | null {
  const row = MATRIX_BY_ENGINE.get(engine);
  if (row) {
    if (scrappaEnabled && row.providers.includes("scrappa")) return "scrappa";
    return row.provider;
  }
  if (engine === "claude" || engine === "perplexity") return "dataforseo";
  return null;
}

export function engineLabel(engine: string): string {
  return MATRIX_BY_ENGINE.get(engine)?.label ?? EXTRA_LABELS[engine] ?? engine;
}

export interface WinbackEngineResult {
  engine: string;
  /** Whether this engine's answer named the brand. */
  mentioned: boolean;
  /** Domains this engine's answer cited; normalized on read. */
  citedDomains: readonly string[];
  /** Provider that served this answer, when known. */
  provider?: string | null;
}

export interface WinbackRun {
  runId: string;
  /** ISO timestamp, when the data source has one. */
  createdAt?: string | null;
  engines: readonly WinbackEngineResult[];
}

export interface EngineMatrixRow {
  engine: string;
  label: string;
  provider: string | null;
  mentioned: boolean;
  /** Share of this engine's answers that named the brand, 0-100. */
  score: number;
  /** Number of answers summarized for this engine. */
  answers: number;
  citedDomainCount: number;
}

export interface EngineMatrixRun {
  runId: string;
  createdAt: string | null;
  engines: EngineMatrixRow[];
}

interface EngineBucket {
  engine: string;
  entries: WinbackEngineResult[];
  domains: string[];
}

function normalizedDomains(domains: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of domains) {
    const host = normalizeHost(value.trim());
    if (!host || seen.has(host)) continue;
    seen.add(host);
    result.push(host);
  }
  return result;
}

/** Group a run's engine entries in first-seen order, normalizing citations. */
function bucketEngines(run: WinbackRun): EngineBucket[] {
  const buckets = new Map<string, EngineBucket>();
  for (const entry of run.engines) {
    let bucket = buckets.get(entry.engine);
    if (!bucket) {
      bucket = { engine: entry.engine, entries: [], domains: [] };
      buckets.set(entry.engine, bucket);
    }
    bucket.entries.push(entry);
    const seen = new Set(bucket.domains);
    for (const domain of normalizedDomains(entry.citedDomains)) {
      if (seen.has(domain)) continue;
      seen.add(domain);
      bucket.domains.push(domain);
    }
  }
  return [...buckets.values()];
}

function bucketProvider(
  bucket: EngineBucket,
  options: WinbackOptions,
): string | null {
  const explicit = bucket.entries.find((entry) => entry.provider)?.provider;
  return explicit || engineProvider(bucket.engine, options);
}

/**
 * Per-engine matrix for one run: whether the brand was mentioned, its
 * visibility score over the engine's answers, citations count and provider.
 */
export function summarizeEngineMatrix(
  run: WinbackRun,
  options: WinbackOptions = {},
): EngineMatrixRun {
  return {
    runId: run.runId,
    createdAt: run.createdAt ?? null,
    engines: bucketEngines(run).map((bucket) => ({
      engine: bucket.engine,
      label: engineLabel(bucket.engine),
      provider: bucketProvider(bucket, options),
      mentioned: bucket.entries.some((entry) => entry.mentioned),
      score: visibilityScore(
        bucket.entries.map((entry) => ({ mentioned: entry.mentioned })),
      ),
      answers: bucket.entries.length,
      citedDomainCount: bucket.domains.length,
    })),
  };
}

export interface WinbackEngineRef {
  engine: string;
  provider: string | null;
}

export interface WinbackCitation {
  domain: string;
  /** The first engine that cited the domain before and no longer does. */
  engine: string;
  /** Provider of the first losing engine. */
  provider: string | null;
  /** Every engine that lost this domain. */
  engines: WinbackEngineRef[];
}

export interface EngineWinback {
  engine: string;
  provider: string | null;
  domains: string[];
}

export interface CitationWinback {
  /**
   * Domains cited anywhere in the previous run and nowhere in the latest,
   * with the engines that lost them.
   */
  overall: WinbackCitation[];
  /** Per-engine losses: domains that engine cited before and no longer does. */
  byEngine: EngineWinback[];
}

/**
 * Compare a prompt's previous and latest runs (each with cited domains per
 * engine) and list the citations to win back, overall and per engine.
 */
export function citationWinback(
  previous: WinbackRun,
  latest: WinbackRun,
  options: WinbackOptions = {},
): CitationWinback {
  const previousBuckets = bucketEngines(previous);
  const latestBuckets = new Map(
    bucketEngines(latest).map((bucket) => [bucket.engine, bucket]),
  );
  const latestAll = new Set(
    [...latestBuckets.values()].flatMap((bucket) => bucket.domains),
  );
  const previousAll: string[] = [];
  const previousAllSeen = new Set<string>();
  for (const bucket of previousBuckets) {
    for (const domain of bucket.domains) {
      if (previousAllSeen.has(domain)) continue;
      previousAllSeen.add(domain);
      previousAll.push(domain);
    }
  }

  const overall: WinbackCitation[] = [];
  for (const domain of previousAll) {
    if (latestAll.has(domain)) continue;
    const engines = previousBuckets
      .filter((bucket) => bucket.domains.includes(domain))
      .map((bucket) => ({
        engine: bucket.engine,
        provider: bucketProvider(bucket, options),
      }));
    const first = engines[0];
    if (!first) continue;
    overall.push({
      domain,
      engine: first.engine,
      provider: first.provider,
      engines,
    });
  }

  const byEngine: EngineWinback[] = [];
  for (const bucket of previousBuckets) {
    const stillCited = new Set(latestBuckets.get(bucket.engine)?.domains ?? []);
    const domains = bucket.domains.filter((domain) => !stillCited.has(domain));
    if (!domains.length) continue;
    byEngine.push({
      engine: bucket.engine,
      provider: bucketProvider(bucket, options),
      domains,
    });
  }

  return { overall, byEngine };
}
