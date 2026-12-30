import type { BillingCustomerContext } from "@/server/billing/subscription";
import {
  fetchCloroLiveSerpsBatch,
  postCloroRankCheckTasksOnHold,
  type CloroCreditHold,
} from "./cloro/metered";
import {
  fetchCloroLiveSerp,
  fetchCloroRankCheckTaskResult,
} from "./cloro/serp";
import {
  createDataforseoClient,
  fetchRankCheckTaskResult,
  fetchSerpTaskResult,
  type PostedRankCheckTask,
  type SerpTaskQuery,
  type SerpLiveItem,
} from "./dataforseo";
import type { RankCheckPostInput, SerpQuery } from "./dataforseo/serp";
// oxlint-disable-next-line openseo/billing-imports -- website research settles all live spend together in finally
import { fetchLiveSerp } from "./dataforseo/serp";
import { DataforseoChargedTaskError } from "./dataforseo/envelope";
import { AppError } from "./errors";
import { chooseSerpProvider, type SerpProvider } from "./serp-provider";
import { fetchLitescrapeLiveSerp } from "./litescrape/serp";
import { fetchLitescrapeLiveSerpsBatch } from "./litescrape/metered";
import {
  hasLitescrapeAccess,
} from "./provider-access";
import { getOptionalEnvValue } from "./runtime-env";

/**
 * Providers that serve live organic SERP *research* reads. Rank checks keep
 * their own queue-based providers (DataForSEO, Cloro): LiteScrape has no
 * task queue here and is opt-in for research with SERP_PROVIDER=litescrape.
 */
type ResearchProvider = SerpProvider | "litescrape";
import { supportsCloroSerp } from "./serp-results";

type Billed = (costUsd: number) => void;
type KeywordBatch<T> = (
  customer: BillingCustomerContext,
  queries: SerpTaskQuery[],
  onBilled?: Billed,
) => Promise<PromiseSettledResult<T>[]>;
interface OrganicSerps {
  live: (
    query: SerpQuery,
    signal?: AbortSignal,
  ) => ReturnType<typeof fetchLiveSerp>;
  liveRetries: number;
  keywords: KeywordBatch<string | SerpLiveItem[]>;
  postRanks: (
    customer: BillingCustomerContext,
    input: RankCheckPostInput,
  ) => Promise<{ tasks: PostedRankCheckTask[]; hold: CloroCreditHold | null }>;
  pollRank:
    | typeof fetchRankCheckTaskResult
    | typeof fetchCloroRankCheckTaskResult;
}

const providers = {
  dataforseo: {
    live: (query) => fetchLiveSerp(query),
    liveRetries: 3,
    keywords: (customer, queries, onBilled) =>
      createDataforseoClient(customer).serp.taskPostBatch(queries, onBilled),
    postRanks: async (customer, input) => ({
      tasks:
        await createDataforseoClient(customer).serp.rankCheckTaskPost(input),
      hold: null,
    }),
    pollRank: (input) => fetchRankCheckTaskResult(input),
  },
  cloro: {
    live: (query, signal) => fetchCloroLiveSerp(query, { signal }),
    // Cloro handles retries inside the original search deadline.
    liveRetries: 0,
    keywords: (customer, queries, onBilled) =>
      fetchCloroLiveSerpsBatch(customer, queries, onBilled),
    postRanks: (customer, input) =>
      postCloroRankCheckTasksOnHold(customer, input),
    pollRank: (input) => fetchCloroRankCheckTaskResult(input),
  },
} satisfies Record<SerpProvider, OrganicSerps>;

/** Live research adapters, including the opt-in LiteScrape one. */
const researchProviders = {
  ...providers,
  litescrape: {
    live: (query: SerpQuery) => fetchLitescrapeLiveSerp(query),
    // LiteScrape retries 429/5xx internally; one outer retry covers a stall.
    liveRetries: 1,
    keywords: (customer, queries, onBilled) =>
      fetchLitescrapeLiveSerpsBatch(customer, queries, onBilled),
  },
} satisfies Record<
  ResearchProvider,
  Pick<OrganicSerps, "live" | "liveRetries" | "keywords">
>;

/**
 * LiteScrape serves research reads when self-hosted config asks for it
 * (SERP_PROVIDER=litescrape with LITESCRAPE_API_KEY set); everything else
 * falls through to the hosted rollout / Cloro selection.
 */
async function chooseResearchProvider(options?: {
  locationCode?: number;
  depth?: number;
}): Promise<ResearchProvider> {
  if (await hasLitescrapeAccess()) {
    const configured = (await getOptionalEnvValue("SERP_PROVIDER"))
      ?.trim()
      .toLowerCase();
    if (configured === "litescrape") return "litescrape";
  }
  return chooseSerpProvider(options);
}

/** Website research settles all attempts together, including billed task failures. */
export async function researchSerp(
  query: SerpQuery,
  onBilled: (provider: ResearchProvider, costUsd: number) => void,
  signal?: AbortSignal,
) {
  const provider = await chooseResearchProvider(query);
  const adapter = researchProviders[provider];
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await adapter.live(query, signal);
      onBilled(provider, response.billing.costUsd);
      return response.data;
    } catch (error) {
      if (error instanceof DataforseoChargedTaskError)
        onBilled(provider, error.billing.costUsd);

      if (
        attempt > adapter.liveRetries ||
        !(error instanceof AppError) ||
        error.code !== "UPSTREAM_UNAVAILABLE" ||
        error.name === "DataForSEOTimeoutError"
      )
        throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 1000 * 2 ** (attempt - 1)),
      );
    }
  }
}

/** Only fresh, eligible queries can run live. Existing receipts always belong to DataForSEO. */
export async function keywordSerps(
  customer: BillingCustomerContext,
  onBilled?: Billed,
) {
  const selected = await chooseResearchProvider();
  return {
    post: (queries: SerpTaskQuery[]) =>
      providers.dataforseo.keywords(customer, queries, onBilled),
    live:
      selected === "dataforseo"
        ? undefined
        : {
            supports: (query: SerpTaskQuery) =>
              !query.finalUrls &&
              (selected === "litescrape" ||
                supportsCloroSerp(query.locationCode, query.depth)),
            fetch: (queries: SerpTaskQuery[]) =>
              researchProviders[selected].keywords(customer, queries, onBilled),
          },
    collect: fetchSerpTaskResult,
  };
}

export function postRankSerps(
  provider: SerpProvider,
  customer: BillingCustomerContext,
  input: RankCheckPostInput,
) {
  return providers[provider].postRanks(customer, input);
}

export function pollRankSerp(task: PostedRankCheckTask, targetDomain: string) {
  const provider = task.provider ?? "dataforseo";
  const { taskId, keyword, keywordId } = task;
  return providers[provider].pollRank({
    taskId,
    keyword,
    keywordId,
    targetDomain,
  });
}
