import { describe, expect, it, vi } from "vitest";
import {
  litescrapeRequest,
  litescrapeServesEngine,
  parseLitescrapeAnswer,
} from "./litescrape";

vi.mock("cloudflare:workers", () => ({ env: {} }));

const market = { locationCode: 2840, languageCode: "en" };

describe("LiteScrape AI request shape", () => {
  it("routes each engine to its endpoint with country and language", () => {
    expect(
      litescrapeRequest("google_ai_overview", "best coffee", market),
    ).toEqual({
      path: "/api/google/ai-overview",
      body: { q: "best coffee", gl: "us", hl: "en" },
    });
    expect(litescrapeRequest("google_ai_mode", "best coffee", market)).toEqual({
      path: "/api/google/ai-mode",
      body: { q: "best coffee", gl: "us", hl: "en" },
    });
    expect(litescrapeRequest("gemini", "best coffee", market)).toEqual({
      path: "/api/google/gemini",
      body: { prompt: "best coffee", hl: "en", include_citations: true },
    });
    expect(litescrapeRequest("chatgpt", "best coffee", market)).toEqual({
      path: "/api/chatgpt/chat/completions",
      body: {
        model: "chatgpt",
        messages: [{ role: "user", content: "best coffee" }],
      },
    });
  });

  it("refuses engines LiteScrape does not serve", () => {
    expect(() => litescrapeRequest("claude", "x", market)).toThrowError(
      /cannot collect/,
    );
    expect(litescrapeServesEngine("claude")).toBe(false);
    expect(litescrapeServesEngine("perplexity")).toBe(false);
    expect(litescrapeServesEngine("chatgpt")).toBe(true);
  });
});

describe("LiteScrape AI answer parsing", () => {
  it("reads a Google AI Overview with blocks and citations", () => {
    const answer = parseLitescrapeAnswer("google_ai_overview", {
      ai_overview: {
        text_blocks: [
          { type: "paragraph", snippet: "Start with a 1:15 ratio." },
          { type: "heading", snippet: "The 4 Basics" },
          {
            type: "list",
            list: [{ title: "Beans & grind:", snippet: "Use fresh beans." }],
          },
        ],
        references: [
          { index: 0, link: "https://beanbox.com/blog", title: "Bean Box" },
        ],
      },
      billed: true,
    });
    expect(answer?.answerMarkdown).toBe(
      "Start with a 1:15 ratio.\n\n## The 4 Basics\n\n- Beans & grind: Use fresh beans.",
    );
    expect(answer?.citations).toEqual([
      {
        url: "https://beanbox.com/blog",
        domain: "beanbox.com",
        title: "Bean Box",
        position: 1,
      },
    ]);
  });

  it("treats an unserved AI Overview as an empty answer, not an error", () => {
    expect(
      parseLitescrapeAnswer("google_ai_overview", { ai_overview: null }),
    ).toEqual({
      answerMarkdown: null,
      answerText: "",
      citations: [],
      collectedAt: null,
    });
  });

  it("parses Google AI Mode blocks and references", () => {
    const answer = parseLitescrapeAnswer("google_ai_mode", {
      text_blocks: [
        { type: "paragraph", snippet: "Freshly roasted beans win." },
      ],
      references: [
        {
          index: 0,
          link: "https://www.coffeereview.com/top-50/",
          title: "Top 50",
        },
      ],
    });
    expect(answer?.answerMarkdown).toBe("Freshly roasted beans win.");
    expect(answer?.citations[0]?.domain).toBe("coffeereview.com");
  });

  it("parses a Gemini answer with citations", () => {
    const answer = parseLitescrapeAnswer("gemini", {
      text: "The best beans depend on how you brew.",
      citation_status: "cited",
      citations: [
        {
          url: "https://beanbox.com/blog/best-coffee-beans",
          title: "Bean Box",
        },
      ],
    });
    expect(answer?.answerText).toContain("best beans");
    expect(answer?.citations[0]).toMatchObject({
      domain: "beanbox.com",
      position: 1,
    });
  });

  it("parses a ChatGPT answer with citations", () => {
    const answer = parseLitescrapeAnswer("chatgpt", {
      choices: [
        { message: { role: "assistant", content: "Try RAVE Coffee." } },
      ],
      citations: [{ url: "https://ravecoffee.co.uk", title: "RAVE" }],
    });
    expect(answer?.answerMarkdown).toBe("Try RAVE Coffee.");
    expect(answer?.citations).toEqual([
      {
        url: "https://ravecoffee.co.uk",
        domain: "ravecoffee.co.uk",
        title: "RAVE",
        position: 1,
      },
    ]);
  });

  it("rejects an unreadable payload", () => {
    expect(parseLitescrapeAnswer("chatgpt", { nope: true })).toBeNull();
    expect(parseLitescrapeAnswer("gemini", "not-an-object")).toBeNull();
  });
});
