import { hasScrappaAccess } from "@/server/lib/provider-access";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { isDomainTarget } from "@/server/lib/scrappa/backlinks";

/**
 * Self-hosted opt-in. `BACKLINKS_PROVIDER=scrappa` moves backlinks summary /
 * rows / referring domains (bare-domain targets only) to Scrappa, and
 * `KEYWORD_VOLUME_PROVIDER=scrappa` moves keyword volume / CPC / difficulty to
 * Scrappa's Ubersuggest family. Everything else stays on DataForSEO.
 */
async function scrappaEnabled(envName: string): Promise<boolean> {
  if (!(await hasScrappaAccess())) return false;
  const value = (await getOptionalEnvValue(envName))?.trim().toLowerCase();
  return value === "scrappa";
}

export function scrappaBacklinksEnabled(): Promise<boolean> {
  return scrappaEnabled("BACKLINKS_PROVIDER");
}

export function scrappaKeywordVolumeEnabled(): Promise<boolean> {
  return scrappaEnabled("KEYWORD_VOLUME_PROVIDER");
}

/** Whether Scrappa can serve this backlinks summary/rows target at all. */
export async function backlinksTargetServable(
  target: string,
): Promise<boolean> {
  return (await scrappaBacklinksEnabled()) && isDomainTarget(target);
}
