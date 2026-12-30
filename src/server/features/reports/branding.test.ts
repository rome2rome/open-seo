import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_BRAND_ACCENT,
  DEFAULT_BRAND_TITLE,
  reportBranding,
  resolveReportBranding,
} from "./branding";

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
}));

vi.mock("cloudflare:workers", () => ({ env: mocks.env }));

beforeEach(() => {
  delete mocks.env.APP_TITLE;
  delete mocks.env.APP_LOGO_URL;
  delete mocks.env.APP_ACCENT;
});

describe("reportBranding", () => {
  it("keeps the stock OpenSEO brand when nothing is configured", async () => {
    await expect(resolveReportBranding()).resolves.toEqual({
      title: DEFAULT_BRAND_TITLE,
      logoUrl: null,
      accent: DEFAULT_BRAND_ACCENT,
      whiteLabel: false,
    });
  });

  it("reads the brand from the deployment environment", async () => {
    mocks.env.APP_TITLE = "Acme Rank";
    mocks.env.APP_LOGO_URL = "https://cdn.acme.test/logo.png";
    mocks.env.APP_ACCENT = "#E11D48";

    await expect(resolveReportBranding()).resolves.toEqual({
      title: "Acme Rank",
      logoUrl: "https://cdn.acme.test/logo.png",
      accent: "#e11d48",
      whiteLabel: true,
    });
  });

  it("expands a three-digit accent and rejects anything that is not a hex colour", () => {
    expect(reportBranding({ accent: "#AbC" }).accent).toBe("#aabbcc");
    // The accent reaches an inlined style element, so only hex colours pass.
    expect(reportBranding({ accent: "red;}</style><script>" }).accent).toBe(
      DEFAULT_BRAND_ACCENT,
    );
    expect(reportBranding({ accent: "oklch(50% 0.12 262)" }).accent).toBe(
      DEFAULT_BRAND_ACCENT,
    );
  });

  it("accepts only https or root-relative logo URLs", () => {
    expect(reportBranding({ logoUrl: "/brand.svg" }).logoUrl).toBe(
      "/brand.svg",
    );
    expect(
      reportBranding({ logoUrl: "http://acme.test/logo.png" }).logoUrl,
    ).toBe(null);
    expect(reportBranding({ logoUrl: "javascript:alert(1)" }).logoUrl).toBe(
      null,
    );
    expect(reportBranding({ logoUrl: "//evil.test/logo.png" }).logoUrl).toBe(
      null,
    );
    expect(
      reportBranding({ logoUrl: "data:image/svg+xml,<svg/>" }).logoUrl,
    ).toBe(null);
  });

  it("tidies the title and falls back when it is empty", () => {
    expect(reportBranding({ title: "  Acme \n  Rank " }).title).toBe(
      "Acme Rank",
    );
    expect(reportBranding({ title: "   " }).title).toBe(DEFAULT_BRAND_TITLE);
    expect(reportBranding({ title: "x".repeat(80) }).title).toHaveLength(60);
  });

  it("treats any non-stock field as white-label", () => {
    expect(reportBranding({ title: "Acme Rank" }).whiteLabel).toBe(true);
    expect(reportBranding({ logoUrl: "/brand.svg" }).whiteLabel).toBe(true);
    expect(reportBranding({ accent: "#000000" }).whiteLabel).toBe(true);
    expect(reportBranding({}).whiteLabel).toBe(false);
  });
});
