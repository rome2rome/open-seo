/**
 * Suggested-value builders behind `fixRecommendations.ts`.
 *
 * Lives in its own file to stay under the repo's 400-line file limit (the same
 * pattern the audit repository uses for its query modules). Pure functions
 * over one `audit_pages` row plus the parsed `audit_issues.details_json` for
 * the issue on that page: no DB, no network, never throw on partial rows.
 */
import { sort } from "remeda";

/** Page data available to a fix template. */
export interface FixPageData {
  url: string;
  title?: string | null;
  metaDescription?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  canonicalUrl?: string | null;
  headerCanonicalUrl?: string | null;
  robotsMeta?: string | null;
  xRobotsTag?: string | null;
  h1Count?: number;
  h2Count?: number;
  h3Count?: number;
  wordCount?: number;
  imagesTotal?: number;
  imagesMissingAlt?: number;
  statusCode?: number | null;
  redirectUrl?: string | null;
  responseTimeMs?: number | null;
  crawlDepth?: number | null;
  isIndexable?: boolean;
  /** Parsed details_json of the issue row for this page. */
  details?: Record<string, unknown> | null;
}

const TITLE_MAX_CHARS = 60;
const TITLE_MIN_CHARS = 10;
const META_DESCRIPTION_MIN_CHARS = 70;
const META_DESCRIPTION_MAX_CHARS = 160;
const THIN_CONTENT_WORDS = 150;
const SLOW_RESPONSE_MS = 1500;
const TARGET_DEPTH = 3;

function cleanText(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseUrl(url: string): URL | null {
  try {
    return typeof url === "string" ? new URL(url) : null;
  } catch {
    return null;
  }
}

function hostOf(url: string): string {
  const parsed = parseUrl(url);
  return parsed ? parsed.hostname.replace(/^www\./, "") : url;
}

function originOf(url: string): string {
  const parsed = parseUrl(url);
  return parsed ? parsed.origin : url;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function humanize(segment: string): string {
  return segment
    .replace(/[-_]+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Last URL path segment as words; the host when the page is the homepage. */
function pageLabel(page: FixPageData): string {
  const parsed = parseUrl(page.url);
  if (!parsed) return page.url;
  const segments = parsed.pathname.split("/").filter(Boolean).map(safeDecode);
  const last = segments.length > 0 ? segments[segments.length - 1] : undefined;
  return last ? humanize(last) : hostOf(page.url);
}

/** Parent of a URL (`…/blog/post` → `…/blog`, `…/old` → origin `/`). */
function parentUrl(url: string): string {
  const parsed = parseUrl(url);
  if (!parsed) return url;
  const segments = parsed.pathname.split("/").filter(Boolean).slice(0, -1);
  return `${parsed.origin}/${segments.join("/")}`;
}

function clampAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const room = Math.max(max - 1, 1);
  const cut = text.slice(0, room);
  const lastSpace = cut.lastIndexOf(" ");
  const trimmed =
    lastSpace > Math.floor(room * 0.6) ? cut.slice(0, lastSpace) : cut;
  return `${trimmed.trimEnd()}…`;
}

function detailsOf(page: FixPageData): Record<string, unknown> {
  return page.details && typeof page.details === "object" ? page.details : {};
}

function detailString(page: FixPageData, key: string): string {
  const value = detailsOf(page)[key];
  return typeof value === "string" ? value : "";
}

function detailNumber(page: FixPageData, key: string): number | null {
  const value = detailsOf(page)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function detailStrings(page: FixPageData, key: string): string[] {
  const value = detailsOf(page)[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function formatMs(ms: number): string {
  return `${ms.toLocaleString("en-US")} ms`;
}

export function crawlerAllowlistFix(): string {
  return 'Allowlist the "OpenSEO-Audit" user agent in your WAF/bot protection (or Crawler access on Shopify), then re-run the audit';
}

export function renderJavaScriptFix(): string {
  return "Re-run the audit with Render JavaScript on, then serve this content server-side (SSR or prerender) if it is still missing from the HTML";
}

export function rateLimitFix(page: FixPageData): string {
  const status = detailNumber(page, "statusCode");
  const suffix = status ? ` for ${status} responses` : "";
  return `Allowlist the "OpenSEO-Audit" user agent in the rate-limiting rules${suffix}, or re-run the audit with fewer pages`;
}

export function crawlRateLimitFix(): string {
  return 'Re-run the audit after the site\'s rate limit resets, or allowlist the "OpenSEO-Audit" crawler';
}

export function crawlTimeLimitFix(): string {
  return "Re-run the audit with a lower page limit, or with Render JavaScript off";
}

export function crawlCreditsFix(): string {
  return "Re-run the audit with Render JavaScript off so pages do not need the advanced renderer";
}

export function crawlPageLimitFix(page: FixPageData): string {
  const crawled = detailNumber(page, "pagesCrawled");
  const uncrawled = detailNumber(page, "urlsNotCrawled");
  const detail =
    crawled !== null && uncrawled !== null
      ? ` (${crawled} crawled, ${uncrawled} URLs left uncrawled)`
      : "";
  return `Re-run the audit with a higher page limit${detail}, or exclude paths you do not need audited`;
}

/** Server errors, 404s and redirect loops all resolve to the parent section. */
export function parentRedirectFix(page: FixPageData): string {
  return parentUrl(page.url);
}

export function replacementLinkFix(page: FixPageData): string {
  return parentUrl(detailString(page, "targetUrl") || page.url);
}

export function titleFix(page: FixPageData): string {
  const explicit = cleanText(page.ogTitle) || cleanText(page.title);
  if (explicit && explicit.length >= TITLE_MIN_CHARS) {
    return clampAtWord(explicit, TITLE_MAX_CHARS);
  }
  const label = pageLabel(page);
  const host = hostOf(page.url);
  const head = explicit || label;
  const title = host && head !== host ? `${head} | ${host}` : head || host;
  return clampAtWord(title, TITLE_MAX_CHARS);
}

export function shortenTitleFix(page: FixPageData): string {
  const current =
    cleanText(page.title) || cleanText(page.ogTitle) || pageLabel(page);
  return clampAtWord(current, TITLE_MAX_CHARS);
}

export function uniqueTitleFix(page: FixPageData): string {
  const base =
    cleanText(page.ogTitle) || cleanText(page.title) || pageLabel(page);
  const label = pageLabel(page);
  if (label && !base.toLowerCase().includes(label.toLowerCase())) {
    return clampAtWord(`${base} | ${label}`, TITLE_MAX_CHARS);
  }
  return clampAtWord(base, TITLE_MAX_CHARS);
}

export function h1Fix(page: FixPageData): string {
  return cleanText(page.title) || cleanText(page.ogTitle) || pageLabel(page);
}

export function metaDescriptionFix(page: FixPageData): string {
  const explicit =
    cleanText(page.ogDescription) || cleanText(page.metaDescription);
  if (explicit && explicit.length >= META_DESCRIPTION_MIN_CHARS) {
    return clampAtWord(explicit, META_DESCRIPTION_MAX_CHARS);
  }
  const label = pageLabel(page);
  const host = hostOf(page.url);
  const lead = explicit
    ? explicit.replace(/[.!?]+$/, "")
    : `Everything you need to know about ${label.toLowerCase()}`;
  const draft = `${lead}. Explore ${label} on ${host} for details, options and next steps.`;
  const padded =
    draft.length < META_DESCRIPTION_MIN_CHARS
      ? `${draft} Get started today.`
      : draft;
  return clampAtWord(padded, META_DESCRIPTION_MAX_CHARS);
}

export function trimMetaDescriptionFix(page: FixPageData): string {
  const current =
    cleanText(page.metaDescription) || cleanText(page.ogDescription);
  return current
    ? clampAtWord(current, META_DESCRIPTION_MAX_CHARS)
    : metaDescriptionFix(page);
}

export function uniqueMetaDescriptionFix(page: FixPageData): string {
  const base = cleanText(page.metaDescription) || cleanText(page.ogDescription);
  if (!base) return metaDescriptionFix(page);
  const label = pageLabel(page);
  const host = hostOf(page.url);
  if (base.toLowerCase().includes(label.toLowerCase())) {
    return clampAtWord(base, META_DESCRIPTION_MAX_CHARS);
  }
  return clampAtWord(
    `${label} on ${host}: ${base}`,
    META_DESCRIPTION_MAX_CHARS,
  );
}

/** Shortest URL in a duplicate group reads best as the canonical. */
export function canonicalUrlFix(page: FixPageData): string {
  const candidates = [page.url, ...detailStrings(page, "otherUrls")].filter(
    (url) => url.length > 0,
  );
  const sorted = sort(
    candidates,
    (a, b) => a.length - b.length || a.localeCompare(b),
  );
  return sorted[0] ?? page.url;
}

export function redirectChainFix(page: FixPageData): string {
  const finalUrl = detailString(page, "finalUrl");
  if (finalUrl) return finalUrl;
  const hops = detailStrings(page, "hops");
  return hops.length > 0 ? hops[hops.length - 1] : page.url;
}

export function canonicalConflictFix(page: FixPageData): string {
  return (
    detailString(page, "htmlCanonical") ||
    cleanText(page.canonicalUrl) ||
    page.url
  );
}

export function multipleH1Fix(page: FixPageData): string {
  const h1Count = detailNumber(page, "h1Count") ?? page.h1Count ?? 0;
  return h1Count > 1
    ? `Demote ${h1Count - 1} of ${h1Count} H1s to H2`
    : "Keep one H1 and demote any extra H1s to H2";
}

export function thinContentFix(page: FixPageData): string {
  const words = detailNumber(page, "wordCount") ?? page.wordCount ?? 0;
  return `Expand to at least ${THIN_CONTENT_WORDS} words of useful content (currently ${words}) or noindex and consolidate this page`;
}

export function altTextFix(page: FixPageData): string {
  const missing =
    detailNumber(page, "imagesMissingAlt") ?? page.imagesMissingAlt ?? 0;
  const total = detailNumber(page, "imagesTotal") ?? page.imagesTotal ?? 0;
  return missing > 0
    ? `Add alt text to ${missing} of ${total} images (use alt="" only for decorative images)`
    : 'Add descriptive alt text to every meaningful image (use alt="" only for decorative images)';
}

export function orphanLinkFix(page: FixPageData): string {
  return `Add an internal link to ${page.url} from the homepage (${originOf(page.url)}/) or main navigation`;
}

export function outgoingLinksFix(page: FixPageData): string {
  const home = `${originOf(page.url)}/`;
  const parent = parentUrl(page.url);
  return parent && parent !== home
    ? `Add links to ${home} and ${parent}`
    : `Add links to ${home} and related pages`;
}

export function headingOrderFix(): string {
  return "Renumber headings so levels descend one step at a time (H1 → H2 → H3), with no skips";
}

export function slowResponseFix(page: FixPageData): string {
  const ms = detailNumber(page, "responseTimeMs") ?? page.responseTimeMs;
  const current =
    typeof ms === "number" && Number.isFinite(ms)
      ? formatMs(ms)
      : `over ${formatMs(SLOW_RESPONSE_MS)}`;
  return `Cache or statically generate this route (currently ${current}; target under ${formatMs(SLOW_RESPONSE_MS)})`;
}

export function indexDirectiveFix(): string {
  return "index, follow";
}

export function selfCanonicalFix(page: FixPageData): string {
  return page.url;
}

export function deepPageFix(page: FixPageData): string {
  const depth = detailNumber(page, "crawlDepth") ?? page.crawlDepth ?? null;
  const home = `${originOf(page.url)}/`;
  return depth !== null
    ? `Add a link from ${home} to reduce the click depth from ${depth} to ${TARGET_DEPTH} or fewer`
    : `Add a link from ${home} (hub or navigation) so this page is ${TARGET_DEPTH} or fewer clicks deep`;
}
