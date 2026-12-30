import type { BillingCustomerContext } from "@/server/billing/subscription";
import { meterProviderCalls } from "@/server/billing/search";
import { fetchLitescrapeLiveSerp } from "@/server/lib/litescrape/serp";
import { litescrapeSerpUsd } from "@/server/lib/litescrape/pricing";
import { SERP_ANALYSIS_DEPTH } from "@/server/lib/dataforseo/serp";
import type { SerpQuery } from "@/server/lib/dataforseo/serp";

/**
 * A batch of live organic SERPs through LiteScrape, metered per query: one
 * credit hold per call, each settled on the requests LiteScrape actually
 * billed. Resolves per query, in order, like the DataForSEO and Cloro batches.
 */
export async function fetchLitescrapeLiveSerpsBatch(
  customer: BillingCustomerContext,
  queries: SerpQuery[],
  onBilled?: (costUsd: number) => void,
) {
  return Promise.allSettled(
    queries.map(async (query) => {
      const [result] = await meterProviderCalls(
        { customer, provider: "litescrape", creditFeature: "keyword_research" },
        [
          {
            estimatedUsd: litescrapeSerpUsd(query.depth ?? SERP_ANALYSIS_DEPTH),
            execute: () => fetchLitescrapeLiveSerp(query),
          },
        ],
        onBilled,
      );
      if (result.status === "rejected") throw result.reason;
      return result.value;
    }),
  );
}
