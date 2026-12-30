import { getOptionalEnvValue } from "@/server/lib/runtime-env";

// SearchAtlas sells "White-label dashboards and reporting" on Pro and Agency:
// reports and share pages ship "under your brand" (logo, name, colors) —
// docs/searchatlas/feature-map.md. The clone brands the two public faces it
// has in v1, the report share page (`/s/<token>`) and its social image.
//
// v1 storage is the deployment environment only: a branding settings table
// would need a database migration, and the existing per-user preference
// columns (currency, distance unit) cannot describe a deployment's brand.
// The settings screen shows these resolved values read-only
// (src/serverFunctions/branding.ts) until a table is added.

export const DEFAULT_BRAND_TITLE = "OpenSEO";
// sRGB for the app's light primary, oklch(50% 0.12 262) in app.css.
export const DEFAULT_BRAND_ACCENT = "#3c61a7";

/** The environment variables that set the brand, one per field. */
export const REPORT_BRANDING_ENV = {
  title: "APP_TITLE",
  logoUrl: "APP_LOGO_URL",
  accent: "APP_ACCENT",
} as const;

export type ReportBranding = {
  /** Product name in page titles, preview tags, the social image and meta lines. */
  title: string;
  /** https URL or root-relative path of the brand mark; null uses the stock logo. */
  logoUrl: string | null;
  /** Six-digit hex, the share page's primary colour and the social accent bar. */
  accent: string;
  /** True when any part differs from stock OpenSEO: vendor marketing comes off. */
  whiteLabel: boolean;
};

const MAX_TITLE_LENGTH = 60;
const MAX_LOGO_URL_LENGTH = 2048;
// Only hex colours reach the inlined stylesheet, so the value cannot close the
// declaration or the style element.
const ACCENT_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function normalizeTitle(input: string | undefined): string {
  const title = (input ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TITLE_LENGTH)
    .trim();
  return title || DEFAULT_BRAND_TITLE;
}

function normalizeLogoUrl(input: string | undefined): string | null {
  const value = (input ?? "").trim();
  if (!value || value.length > MAX_LOGO_URL_LENGTH) return null;
  // Root-relative asset on this origin; `//host` is not a path.
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url = new URL(value);
    // The share page and the image route are https; an http or data: logo is
    // refused rather than mixing content or embedding scriptable markup.
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function normalizeAccent(input: string | undefined): string {
  const value = (input ?? "").trim();
  if (!ACCENT_PATTERN.test(value)) return DEFAULT_BRAND_ACCENT;
  const hex = value.slice(1).toLowerCase();
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((digit) => digit + digit)
          .join("")
      : hex;
  return `#${full}`;
}

/** The brand from raw inputs, each falling back to the stock value. */
export function reportBranding(input: {
  title?: string;
  logoUrl?: string;
  accent?: string;
}): ReportBranding {
  const title = normalizeTitle(input.title);
  const logoUrl = normalizeLogoUrl(input.logoUrl);
  const accent = normalizeAccent(input.accent);
  return {
    title,
    logoUrl,
    accent,
    whiteLabel:
      title !== DEFAULT_BRAND_TITLE ||
      logoUrl !== null ||
      accent !== DEFAULT_BRAND_ACCENT,
  };
}

/** The brand for this deployment: env overrides, then the stock OpenSEO look. */
export async function resolveReportBranding(): Promise<ReportBranding> {
  // Read one at a time: the env lookup caches its first load, and concurrent
  // first calls can race that cache.
  const title = await getOptionalEnvValue(REPORT_BRANDING_ENV.title);
  const logoUrl = await getOptionalEnvValue(REPORT_BRANDING_ENV.logoUrl);
  const accent = await getOptionalEnvValue(REPORT_BRANDING_ENV.accent);
  return reportBranding({ title, logoUrl, accent });
}
