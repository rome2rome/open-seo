import { describe, expect, it, vi } from "vitest";
import {
  isDomainTarget,
  mapScrappaBacklinksRows,
  mapScrappaBacklinksSummary,
  mapScrappaReferringDomains,
  parseScrappaBacklinks,
} from "./backlinks";
import {
  parseScrappaKeywordBulk,
  toAdsKeywordItem,
  toLabsKeywordItem,
} from "./keywords";
import { SCRAPPA_USD_PER_CALL } from "./pricing";

vi.mock("cloudflare:workers", () => ({ env: {} }));

const BACKLINKS_RESPONSE = {
  success: true,
  data: {
    domain: "sergentmajorbulgaria.com",
    found: true,
    summary: {
      domain_score: 20,
      backlinks: 3647,
      referring_domains: 1718,
      follow_backlinks: 3563,
      nofollow_backlinks: 84,
    },
    backlinks: [
      {
        url_from: "https://www.vmcmarbleandgranite.com/all/339/24.html",
        url_to: "https://sergentmajorbulgaria.com/",
        title: "Boost your Google rankings",
        anchor: "professional dofollow link building",
        nofollow: false,
        page_score: 25,
        domain_score: 62,
        spam_score: 54,
        first_seen: "2026-12-20",
        last_seen: "2026-12-20",
      },
    ],
  },
  meta: { endpoint_family: "backlinks", billable: true },
};

const KEYWORD_BULK_RESPONSE = {
  success: true,
  data: {
    location: 2840,
    language: "en",
    keywords: [
      {
        keyword: "espresso machine",
        volume: 368000,
        cpc: 1.15,
        competition: 1,
        seo_difficulty: 24,
      },
    ],
  },
  meta: { endpoint_family: "keyword_bulk", billable: true },
};

describe("Scrappa backlinks mapping", () => {
  const payload = parseScrappaBacklinks(BACKLINKS_RESPONSE);

  it("maps the summary onto the DataForSEO summary item", () => {
    expect(
      mapScrappaBacklinksSummary("sergentmajorbulgaria.com", payload),
    ).toMatchObject({
      target: "sergentmajorbulgaria.com",
      rank: 20,
      backlinks: 3647,
      referring_domains: 1718,
    });
  });

  it("maps links onto backlinks rows with hostname, dofollow and scores", () => {
    expect(mapScrappaBacklinksRows(payload)[0]).toMatchObject({
      item_type: "backlink",
      domain_from: "vmcmarbleandgranite.com",
      url_from: "https://www.vmcmarbleandgranite.com/all/339/24.html",
      url_to: "https://sergentmajorbulgaria.com/",
      anchor: "professional dofollow link building",
      dofollow: true,
      rank: 25,
      domain_from_rank: 62,
      backlink_spam_score: 54,
      first_seen: "2026-12-20",
    });
  });

  it("derives referring domains without inventing a backlink count", () => {
    const domain = mapScrappaReferringDomains(payload)[0];
    expect(domain).toMatchObject({
      domain: "vmcmarbleandgranite.com",
      rank: 62,
      first_seen: "2026-12-20",
    });
    expect(domain?.backlinks).toBeUndefined();
  });

  it("only accepts a bare domain as a target", () => {
    expect(isDomainTarget("example.com")).toBe(true);
    expect(isDomainTarget("WWW.Example.co.uk")).toBe(true);
    expect(isDomainTarget("https://example.com/page")).toBe(false);
    expect(isDomainTarget("example.com/blog")).toBe(false);
    expect(isDomainTarget("*.example.com")).toBe(false);
  });
});

describe("Scrappa keyword volume mapping", () => {
  const metrics = parseScrappaKeywordBulk(KEYWORD_BULK_RESPONSE);

  it("maps to a Google Ads search_volume item", () => {
    expect(toAdsKeywordItem(metrics[0]!)).toEqual({
      keyword: "espresso machine",
      search_volume: 368000,
      cpc: 1.15,
      competition: "HIGH",
      competition_index: 100,
      monthly_searches: null,
    });
  });

  it("maps to a Labs keyword overview item with difficulty", () => {
    expect(toLabsKeywordItem(metrics[0]!)).toMatchObject({
      keyword: "espresso machine",
      keyword_info: {
        search_volume: 368000,
        cpc: 1.15,
        competition: 1,
        competition_level: "HIGH",
      },
      keyword_properties: { keyword_difficulty: 24 },
    });
  });

  it("prices one credit per answered bulk call", () => {
    expect(SCRAPPA_USD_PER_CALL).toBe(0.0003);
  });
});
