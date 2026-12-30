import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderReportSocialImage } from "./reportSocialImage";

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  element: null as ReactElement | null,
}));

vi.mock("cloudflare:workers", () => ({ env: mocks.env }));
// The real ImageResponse compiles WASM; the card is asserted from its element.
vi.mock("takumi-js/response", () => ({
  ImageResponse: class {
    ready = Promise.resolve();
    constructor(element: ReactElement) {
      mocks.element = element;
    }
  },
}));

function rendered(): string {
  if (!mocks.element) throw new Error("The social image was never rendered");
  return renderToStaticMarkup(mocks.element);
}

beforeEach(() => {
  delete mocks.env.APP_TITLE;
  delete mocks.env.APP_LOGO_URL;
  delete mocks.env.APP_ACCENT;
  mocks.element = null;
});

describe("renderReportSocialImage", () => {
  it("draws the deployment's white-label brand on the card", async () => {
    await renderReportSocialImage("Acme SEO audit", "acme.com", {
      title: "Acme Rank",
      logoUrl: "https://cdn.acme.test/logo.png",
      accent: "#e11d48",
      whiteLabel: true,
    });
    const html = rendered();

    expect(html).toContain("Acme Rank");
    expect(html).toContain('src="https://cdn.acme.test/logo.png"');
    expect(html).toContain("background-color:#e11d48");
    expect(html).toContain("Acme SEO audit");
    expect(html).toContain("acme.com");
    expect(html).not.toContain("OpenSEO");
  });

  it("resolves the brand from the environment when no brand is passed", async () => {
    mocks.env.APP_TITLE = "Env Brand";
    mocks.env.APP_ACCENT = "#112233";

    await renderReportSocialImage("Acme SEO audit", "acme.com");

    expect(rendered()).toContain("Env Brand");
    expect(rendered()).toContain("background-color:#112233");
  });

  it("falls back to the stock OpenSEO card with no branding configured", async () => {
    await renderReportSocialImage("Acme SEO audit", "acme.com");

    expect(rendered()).toContain("OpenSEO");
    expect(rendered()).toContain("background-color:#3c61a7");
  });
});
