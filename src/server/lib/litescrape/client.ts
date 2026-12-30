import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { getLitescrapeFetch } from "@/server/lib/provider-access";
import { parseRetryAfterMs } from "@/server/lib/audit/crawl-throttle";

export const LITESCRAPE_API_BASE = "https://api.litescrape.com";

const LITESCRAPE_REQUEST_TIMEOUT_MS = 120_000;
// 429 and 5xx are free on LiteScrape, so a retry costs nothing.
const LITESCRAPE_MAX_RETRIES = 2;
const LITESCRAPE_RETRY_BACKOFF_MS = 500;
const TRANSIENT_STATUSES = new Set([500, 502, 503, 504, 522, 524]);

const litescrapeErrorSchema = z
  .object({
    error: z.string().optional(),
    error_code: z.string().optional(),
    code: z.string().optional(),
  })
  .passthrough();

export interface LitescrapeResponse {
  json: unknown;
  /** LiteScrape's own `billed` flag: false means the request cost nothing. */
  billed: boolean;
}

export interface LitescrapeRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function classifyHttpError(status: number, path: string, json: unknown) {
  const parsed = litescrapeErrorSchema.safeParse(json);
  const code = parsed.success
    ? (parsed.data.error_code ?? parsed.data.code)
    : undefined;
  const message = parsed.success ? parsed.data.error : undefined;
  const details = {
    provider: "litescrape",
    httpStatus: String(status),
    providerPath: `/litescrape${path}`,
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
    console.error("litescrape.account-error", {
      event: "litescrape.account-error",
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
 * POSTs one LiteScrape endpoint and returns its JSON with the `billed` flag.
 * Retries transient statuses (429 with Retry-After, 5xx) because LiteScrape
 * does not bill a failed request.
 */
export async function postLitescrape(
  path: string,
  body: unknown,
  options: LitescrapeRequestOptions = {},
): Promise<LitescrapeResponse> {
  const litescrapeFetch = await getLitescrapeFetch();
  if (!litescrapeFetch) {
    throw new AppError(
      "INTERNAL_ERROR",
      "LITESCRAPE_API_KEY is not configured",
    );
  }
  const signal =
    options.signal ??
    AbortSignal.timeout(options.timeoutMs ?? LITESCRAPE_REQUEST_TIMEOUT_MS);
  const url = `${LITESCRAPE_API_BASE}${path}`;

  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw timeoutError(path);
    let response: Response;
    try {
      response = await litescrapeFetch(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (isAbort(error)) throw timeoutError(path);
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Search data provider is temporarily unavailable. Try again later.",
        { provider: "litescrape", providerPath: `/litescrape${path}` },
      );
    }

    const json: unknown = await response.json().catch(() => undefined);
    if (response.ok) {
      const billed =
        typeof json === "object" &&
        json !== null &&
        (json as { billed?: unknown }).billed === true;
      return { json, billed };
    }

    if (
      (TRANSIENT_STATUSES.has(response.status) ||
        response.status === 429) &&
      attempt < LITESCRAPE_MAX_RETRIES
    ) {
      const retryAfter = parseRetryAfterMs(
        response.headers.get("retry-after"),
      );
      await sleep(
        retryAfter ?? LITESCRAPE_RETRY_BACKOFF_MS * 2 ** attempt,
        signal,
      );
      continue;
    }
    throw classifyHttpError(response.status, path, json);
  }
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
    { provider: "litescrape", providerPath: `/litescrape${path}` },
  );
  error.name = "LitescrapeTimeoutError";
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
