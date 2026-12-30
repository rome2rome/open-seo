import { z } from "zod";
import { parseRetryAfterMs } from "@/server/lib/audit/crawl-throttle";
import { AppError } from "@/server/lib/errors";
import { getScrappaFetch } from "@/server/lib/provider-access";

export const SCRAPPA_API_BASE = "https://scrappa.co/api";

const SCRAPPA_REQUEST_TIMEOUT_MS = 120_000;
// 429 and 5xx are free on Scrappa, so a retry costs nothing.
const SCRAPPA_MAX_RETRIES = 2;
const SCRAPPA_RETRY_BACKOFF_MS = 500;
const TRANSIENT_STATUSES = new Set([429, 500, 502, 503, 504, 522, 524]);

const scrappaErrorSchema = z
  .object({
    error: z.string().optional(),
    code: z.string().optional(),
    status: z.number().optional(),
  })
  .passthrough();

export interface ScrappaResponse {
  json: unknown;
  /** Scrappa's `meta.billable` flag: empty and failed answers cost nothing. */
  billable: boolean;
}

export interface ScrappaRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export type ScrappaParamValue = string | number | boolean | undefined;

function classifyHttpError(status: number, path: string, json: unknown) {
  const parsed = scrappaErrorSchema.safeParse(json);
  const code = parsed.success ? parsed.data.code : undefined;
  const message = parsed.success ? parsed.data.error : undefined;
  const details = {
    provider: "scrappa",
    httpStatus: String(status),
    providerPath: `/scrappa${path}`,
    ...(code && { providerCode: code }),
  };

  if (status === 400 || status === 422) {
    return new AppError(
      "VALIDATION_ERROR",
      message || "The search request was rejected.",
      details,
    );
  }
  if (status === 429) {
    return new AppError(
      "RATE_LIMITED",
      "Search data provider is busy right now. Try again in a moment.",
      details,
    );
  }
  if (status === 401 || status === 402 || status === 403) {
    console.error("scrappa.account-error", {
      event: "scrappa.account-error",
      path,
      status,
      code,
    });
    return new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Search data provider is temporarily unavailable. Try again later.",
      details,
    );
  }
  if (status >= 500) {
    return new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Search data provider is temporarily unavailable. Try again later.",
      details,
    );
  }
  return new AppError(
    "INTERNAL_ERROR",
    `Search data provider returned HTTP ${status}.`,
    details,
  );
}

/**
 * GETs one Scrappa endpoint and returns its JSON with the billable flag.
 * A body of `success:false` is an error even when the status is 200.
 */
export async function getScrappa(
  path: string,
  params: Record<string, ScrappaParamValue> = {},
  options: ScrappaRequestOptions = {},
): Promise<ScrappaResponse> {
  const scrappaFetch = await getScrappaFetch();
  if (!scrappaFetch) {
    throw new AppError("INTERNAL_ERROR", "SCRAPPA_API_KEY is not configured");
  }
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) query.set(name, String(value));
  }
  const url = `${SCRAPPA_API_BASE}${path}${query.size ? `?${query.toString()}` : ""}`;
  const signal =
    options.signal ??
    AbortSignal.timeout(options.timeoutMs ?? SCRAPPA_REQUEST_TIMEOUT_MS);

  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw timeoutError(path);
    let response: Response;
    try {
      response = await scrappaFetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal,
      });
    } catch (error) {
      if (isAbort(error)) throw timeoutError(path);
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Search data provider is temporarily unavailable. Try again later.",
        { provider: "scrappa", providerPath: `/scrappa${path}` },
      );
    }

    const json: unknown = await response.json().catch(() => undefined);
    if (response.ok) {
      const record = json as { success?: unknown; error?: unknown } | undefined;
      if (record?.success === false || record?.error !== undefined) {
        throw classifyHttpError(400, path, json);
      }
      const meta = (json as { meta?: { billable?: unknown } } | undefined)
        ?.meta;
      return { json, billable: meta?.billable === true };
    }

    if (
      TRANSIENT_STATUSES.has(response.status) &&
      attempt < SCRAPPA_MAX_RETRIES
    ) {
      const retryAfter = parseRetryAfterMs(response.headers.get("retry-after"));
      await sleep(
        retryAfter ?? SCRAPPA_RETRY_BACKOFF_MS * 2 ** attempt,
        signal,
      );
      continue;
    }
    throw classifyHttpError(response.status, path, json);
  }
}

/** The `data` object of a Scrappa response, or a provider fault when absent. */
export function scrappaData(json: unknown): Record<string, unknown> {
  const data = (json as { data?: unknown } | undefined)?.data;
  if (!data || typeof data !== "object") {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Search data provider returned an unexpected response.",
      { provider: "scrappa" },
    );
  }
  return data as Record<string, unknown>;
}

function isAbort(error: unknown) {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function timeoutError(path: string) {
  const error = new AppError(
    "UPSTREAM_UNAVAILABLE",
    "Search data provider timed out. Try again in a moment.",
    { provider: "scrappa", providerPath: `/scrappa${path}` },
  );
  error.name = "ScrappaTimeoutError";
  return error;
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
