import { sort } from "remeda";
import { describe, expect, it } from "vitest";
import { AUDIT_ISSUE_TYPES, type AuditIssueType } from "@/shared/audit-issues";
import {
  FIX_RECOMMENDATIONS,
  getFixRecommendation,
  rankFixRecommendations,
  suggestFixValue,
  type FixPageData,
} from "./fixRecommendations";

// Fixture mirrors one audit_pages row plus the parsed audit_issues.details_json
// for the issue being recommended (see AuditResultsService.test.ts).
const BASE_PAGE: FixPageData = {
  url: "https://site.test/blog/old-post",
  title: "",
  metaDescription: "",
  statusCode: 200,
  responseTimeMs: 400,
  crawlDepth: 2,
  wordCount: 500,
  imagesTotal: 4,
  imagesMissingAlt: 0,
  details: null,
};

const REAL_ISSUE_TYPES = Object.keys(AUDIT_ISSUE_TYPES) as AuditIssueType[];

describe("fix recommendation map coverage", () => {
  it("maps exactly the issue types the audit produces", () => {
    expect(
      sort(Object.keys(FIX_RECOMMENDATIONS), (a, b) => a.localeCompare(b)),
    ).toEqual(sort(REAL_ISSUE_TYPES, (a, b) => a.localeCompare(b)));
  });

  it.each(REAL_ISSUE_TYPES)(
    "%s has a priority, an instruction and a non-throwing fixTemplate",
    (issueType) => {
      const recommendation = FIX_RECOMMENDATIONS[issueType];
      expect([1, 2, 3]).toContain(recommendation.priority);
      expect(recommendation.instruction.trim().length).toBeGreaterThan(0);
      const value = recommendation.fixTemplate(BASE_PAGE);
      expect(typeof value).toBe("string");
      expect(value.trim().length).toBeGreaterThan(0);
    },
  );
});

describe("unknown issue types", () => {
  it("are skipped gracefully and never throw", () => {
    expect(getFixRecommendation("totally-made-up-issue")).toBeNull();
    expect(suggestFixValue("totally-made-up-issue", BASE_PAGE)).toBeNull();
    expect(
      rankFixRecommendations([
        { issueType: "totally-made-up-issue", count: 500 },
        { issueType: "missing-title", count: 1 },
      ]).map((entry) => entry.issueType),
    ).toEqual(["missing-title"]);
  });
});

describe("suggested fix values built from page data", () => {
  it("rewrites a missing title from the URL path", () => {
    const page: FixPageData = {
      ...BASE_PAGE,
      url: "https://site.test/pricing",
      title: "",
    };
    expect(FIX_RECOMMENDATIONS["missing-title"].fixTemplate(page)).toBe(
      "Pricing | site.test",
    );
  });

  it("prefers the Open Graph title for a short title", () => {
    const page: FixPageData = {
      ...BASE_PAGE,
      ogTitle: "Pricing plans for every team",
      title: "Home",
    };
    expect(FIX_RECOMMENDATIONS["title-too-short"].fixTemplate(page)).toBe(
      "Pricing plans for every team",
    );
  });

  it("shortens a title that is too long to 60 characters or fewer", () => {
    const page: FixPageData = {
      ...BASE_PAGE,
      title:
        "The complete guide to pricing plans for every small business owner out there",
    };
    const value = FIX_RECOMMENDATIONS["title-too-long"].fixTemplate(page);
    expect(value.length).toBeLessThanOrEqual(60);
    expect(value.startsWith("The complete guide to pricing")).toBe(true);
  });

  it("drafts a 70–160 character meta description when one is missing", () => {
    const page: FixPageData = {
      ...BASE_PAGE,
      url: "https://site.test/pricing",
      metaDescription: "",
    };
    const value =
      FIX_RECOMMENDATIONS["missing-meta-description"].fixTemplate(page);
    expect(value.length).toBeGreaterThanOrEqual(70);
    expect(value.length).toBeLessThanOrEqual(160);
    expect(value).toContain("Pricing");
  });

  it("expands a short meta description and trims a long one", () => {
    const short = FIX_RECOMMENDATIONS["meta-description-too-short"].fixTemplate(
      { ...BASE_PAGE, metaDescription: "Short" },
    );
    expect(short.length).toBeGreaterThanOrEqual(70);
    expect(short.length).toBeLessThanOrEqual(160);

    const long = FIX_RECOMMENDATIONS["meta-description-too-long"].fixTemplate({
      ...BASE_PAGE,
      metaDescription: "word ".repeat(60).trim(),
    });
    expect(long.length).toBeLessThanOrEqual(160);
  });

  it("differentiates duplicate titles and descriptions by path", () => {
    const page: FixPageData = {
      ...BASE_PAGE,
      url: "https://site.test/products/widget",
      title: "Products",
      metaDescription: "Our products",
    };
    expect(FIX_RECOMMENDATIONS["duplicate-title"].fixTemplate(page)).toBe(
      "Products | Widget",
    );
    const description =
      FIX_RECOMMENDATIONS["duplicate-meta-description"].fixTemplate(page);
    expect(description).not.toBe(page.metaDescription);
    expect(description).toContain("Widget");
  });

  it("suggests the shortest URL as canonical for duplicate content", () => {
    const page: FixPageData = {
      ...BASE_PAGE,
      details: {
        groupSize: 2,
        otherUrls: ["https://site.test/p", "https://site.test/p/longer"],
      },
    };
    expect(FIX_RECOMMENDATIONS["duplicate-content"].fixTemplate(page)).toBe(
      "https://site.test/p",
    );
  });

  it("suggests the parent path as a redirect target for a broken link", () => {
    const page: FixPageData = {
      ...BASE_PAGE,
      details: {
        targetUrl: "https://site.test/blog/old-post",
        targetStatus: 404,
      },
    };
    expect(FIX_RECOMMENDATIONS["broken-internal-link"].fixTemplate(page)).toBe(
      "https://site.test/blog",
    );

    const rootTarget: FixPageData = {
      ...BASE_PAGE,
      details: { targetUrl: "https://site.test/gone", targetStatus: 404 },
    };
    expect(
      FIX_RECOMMENDATIONS["broken-internal-link"].fixTemplate(rootTarget),
    ).toBe("https://site.test/");
  });

  it("suggests the parent path for broken pages and server errors", () => {
    const broken: FixPageData = {
      ...BASE_PAGE,
      url: "https://site.test/blog/missing",
      details: { statusCode: 404 },
    };
    expect(FIX_RECOMMENDATIONS["broken-page"].fixTemplate(broken)).toBe(
      "https://site.test/blog",
    );
    const error: FixPageData = {
      ...BASE_PAGE,
      url: "https://site.test/docs/api/v2",
      details: { statusCode: 500 },
    };
    expect(FIX_RECOMMENDATIONS["server-error"].fixTemplate(error)).toBe(
      "https://site.test/docs/api",
    );
  });

  it("uses the final destination for redirect chains and parent for loops", () => {
    const chain: FixPageData = {
      ...BASE_PAGE,
      details: {
        hops: [
          "https://site.test/a",
          "https://site.test/b",
          "https://site.test/final",
        ],
        finalUrl: "https://site.test/final",
      },
    };
    expect(FIX_RECOMMENDATIONS["redirect-chain"].fixTemplate(chain)).toBe(
      "https://site.test/final",
    );

    const loop: FixPageData = {
      ...BASE_PAGE,
      url: "https://site.test/a",
      details: {
        hops: ["https://site.test/a", "https://site.test/b"],
      },
    };
    expect(FIX_RECOMMENDATIONS["redirect-loop"].fixTemplate(loop)).toBe(
      "https://site.test/",
    );
  });

  it("resolves canonical signals and indexability directives", () => {
    const conflict: FixPageData = {
      ...BASE_PAGE,
      details: {
        htmlCanonical: "https://site.test/keep",
        headerCanonical: "https://site.test/drop",
      },
    };
    expect(
      FIX_RECOMMENDATIONS["canonical-conflict"].fixTemplate(conflict),
    ).toBe("https://site.test/keep");

    const canonicalized: FixPageData = {
      ...BASE_PAGE,
      url: "https://site.test/self",
      details: { canonicalUrl: "https://site.test/other" },
    };
    expect(
      FIX_RECOMMENDATIONS["canonicalized-page"].fixTemplate(canonicalized),
    ).toBe("https://site.test/self");

    expect(FIX_RECOMMENDATIONS["noindex-page"].fixTemplate(BASE_PAGE)).toBe(
      "index, follow",
    );
  });

  it("builds a missing H1 from the title or path", () => {
    expect(
      FIX_RECOMMENDATIONS["missing-h1"].fixTemplate({
        ...BASE_PAGE,
        title: "Pricing plans",
      }),
    ).toBe("Pricing plans");
    expect(
      FIX_RECOMMENDATIONS["missing-h1"].fixTemplate({
        ...BASE_PAGE,
        url: "https://site.test/pricing",
        title: "",
      }),
    ).toBe("Pricing");
  });

  it("quantifies multiple H1s, missing alt text, thin content and slow pages", () => {
    expect(
      FIX_RECOMMENDATIONS["multiple-h1"].fixTemplate({
        ...BASE_PAGE,
        details: { h1Count: 3 },
      }),
    ).toBe("Demote 2 of 3 H1s to H2");

    expect(
      FIX_RECOMMENDATIONS["images-missing-alt"].fixTemplate({
        ...BASE_PAGE,
        details: { imagesMissingAlt: 3, imagesTotal: 7 },
      }),
    ).toContain("3 of 7");

    expect(
      FIX_RECOMMENDATIONS["thin-content"].fixTemplate({
        ...BASE_PAGE,
        details: { wordCount: 40 },
      }),
    ).toContain("40");

    expect(
      FIX_RECOMMENDATIONS["slow-response"].fixTemplate({
        ...BASE_PAGE,
        details: { responseTimeMs: 2400 },
      }),
    ).toContain("2,400 ms");
  });

  it("points orphan and dead-end pages at concrete internal links", () => {
    expect(
      FIX_RECOMMENDATIONS["orphan-page"].fixTemplate({
        ...BASE_PAGE,
        url: "https://site.test/hidden",
      }),
    ).toContain("https://site.test/hidden");

    expect(
      FIX_RECOMMENDATIONS["no-outgoing-links"].fixTemplate({
        ...BASE_PAGE,
        url: "https://site.test/blog/old-post",
      }),
    ).toBe("Add links to https://site.test/ and https://site.test/blog");
  });

  it("states heading and crawl-depth remediation", () => {
    expect(
      FIX_RECOMMENDATIONS["heading-order-skip"].fixTemplate(BASE_PAGE),
    ).toBe(
      "Renumber headings so levels descend one step at a time (H1 → H2 → H3), with no skips",
    );
    expect(
      FIX_RECOMMENDATIONS["deep-page"].fixTemplate({
        ...BASE_PAGE,
        url: "https://site.test/deep/page",
        details: { crawlDepth: 5 },
      }),
    ).toContain("5");
  });

  it("covers crawler and crawl-status issues", () => {
    expect(
      FIX_RECOMMENDATIONS["blocked-page"].fixTemplate({
        ...BASE_PAGE,
        details: { statusCode: 403 },
      }),
    ).toContain("OpenSEO-Audit");

    expect(
      FIX_RECOMMENDATIONS["rate-limited-page"].fixTemplate({
        ...BASE_PAGE,
        details: { statusCode: 429 },
      }),
    ).toContain("429");

    expect(
      FIX_RECOMMENDATIONS["crawl-page-limit"].fixTemplate({
        ...BASE_PAGE,
        details: { pagesCrawled: 100, urlsNotCrawled: 23 },
      }),
    ).toContain("23");

    expect(
      FIX_RECOMMENDATIONS["javascript-rendering-suspected"].fixTemplate(
        BASE_PAGE,
      ),
    ).toMatch(/Render JavaScript/);
    expect(
      FIX_RECOMMENDATIONS["crawl-rate-limited"].fixTemplate(BASE_PAGE),
    ).toMatch(/rate limit/i);
    expect(
      FIX_RECOMMENDATIONS["crawl-time-limit"].fixTemplate(BASE_PAGE),
    ).toMatch(/lower page limit/i);
    expect(
      FIX_RECOMMENDATIONS["crawl-credits-exhausted"].fixTemplate(BASE_PAGE),
    ).toMatch(/Render JavaScript/);
  });

  it("returns a complete suggested fix for known types", () => {
    expect(
      suggestFixValue("missing-title", {
        ...BASE_PAGE,
        url: "https://site.test/pricing",
      }),
    ).toMatchObject({
      issueType: "missing-title",
      priority: 1,
      suggestedValue: "Pricing | site.test",
    });
  });
});

describe("rankFixRecommendations", () => {
  it("puts the most important fix first: severity × affected pages", () => {
    const ranked = rankFixRecommendations([
      { issueType: "missing-title", count: 10 },
      { issueType: "thin-content", count: 10 },
      { issueType: "title-too-long", count: 50 },
    ]);
    expect(ranked.map((entry) => entry.issueType)).toEqual([
      "title-too-long",
      "missing-title",
      "thin-content",
    ]);
    expect(ranked.map((entry) => entry.score)).toEqual([50, 30, 20]);
  });

  it("breaks score ties toward the higher severity", () => {
    const ranked = rankFixRecommendations([
      { issueType: "thin-content", count: 3 },
      { issueType: "missing-title", count: 2 },
    ]);
    expect(ranked.map((entry) => entry.issueType)).toEqual([
      "missing-title",
      "thin-content",
    ]);
    expect(ranked.map((entry) => entry.score)).toEqual([6, 6]);
  });

  it("uses traffic/impact data when the caller has it", () => {
    const ranked = rankFixRecommendations([
      { issueType: "title-too-long", count: 50 },
      { issueType: "thin-content", count: 10, impact: 40 },
    ]);
    expect(ranked[0]).toMatchObject({
      issueType: "thin-content",
      impact: 40,
      score: 80,
    });
  });

  it("carries priority, severity, count and instruction for the caller", () => {
    const [first] = rankFixRecommendations([
      { issueType: "server-error", count: 1 },
    ]);
    expect(first).toMatchObject({
      issueType: "server-error",
      priority: 1,
      severity: "critical",
      count: 1,
    });
    expect(first?.instruction.trim().length).toBeGreaterThan(0);
  });
});
