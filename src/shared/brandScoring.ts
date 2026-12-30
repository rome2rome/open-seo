/** Lowercase a hostname and drop a leading www., for host/domain comparisons. */
export function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

/**
 * Domains cited by scheme URLs in answer text: normalized, deduped, in
 * first-seen order. Bare domains, emails and non-http links are not citations.
 */
export function extractCitedDomains(answer: string): string[] {
  const seen = new Set<string>();
  const urls = /https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  for (const match of answer.matchAll(urls)) {
    const host = normalizeHost(match[1] ?? "");
    if (host && !seen.has(host)) seen.add(host);
  }
  return [...seen];
}

/** Share of answers that mention the brand, 0-100, rounded to a whole percent. */
export function visibilityScore(answers: { mentioned: boolean }[]): number {
  if (answers.length === 0) return 0;
  const hit = answers.filter((answer) => answer.mentioned).length;
  return Math.round((100 * hit) / answers.length);
}
