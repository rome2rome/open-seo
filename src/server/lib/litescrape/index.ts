// Public surface of the LiteScrape integration. LiteScrape serves organic
// Google SERPs at $0.15/1,000 requests (a fraction of DataForSEO's per-page
// price) and answers in the DataForSEO item shape after serp-mapper.ts, so the
// callers of fetchLiveSerp/fetchSerpTaskResult need no change.

export {
  fetchLitescrapeLiveSerp,
  litescrapeSerpChunks,
  litescrapeLocationName,
} from "@/server/lib/litescrape/serp";
export { fetchLitescrapeLiveSerpsBatch } from "@/server/lib/litescrape/metered";
export {
  LITESCRAPE_USD_PER_REQUEST,
  litescrapeSerpRequests,
  litescrapeSerpUsd,
} from "@/server/lib/litescrape/pricing";
export { mapLitescrapeOrganicResults } from "@/server/lib/litescrape/serp-mapper";
