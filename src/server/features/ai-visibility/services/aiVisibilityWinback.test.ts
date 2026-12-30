import { describe, expect, it } from "vitest";
import {
  AI_VISIBILITY_ENGINE_MATRIX,
  citationWinback,
  engineProvider,
  summarizeEngineMatrix,
  type WinbackRun,
} from "./aiVisibilityWinback";

const previous: WinbackRun = {
  runId: "run-previous",
  createdAt: "2026-12-29T10:00:00.000Z",
  engines: [
    {
      engine: "chatgpt",
      mentioned: true,
      citedDomains: ["example.com", "www.docs.example.org", "competitor.io"],
    },
    {
      engine: "gemini",
      mentioned: false,
      citedDomains: ["Example.com", "other.net"],
    },
  ],
};

const latest: WinbackRun = {
  runId: "run-latest",
  createdAt: "2026-12-30T10:00:00.000Z",
  engines: [
    {
      engine: "chatgpt",
      mentioned: true,
      citedDomains: ["example.com"],
    },
    {
      engine: "gemini",
      mentioned: true,
      citedDomains: ["other.net", "new.io"],
    },
  ],
};

describe("AI_VISIBILITY_ENGINE_MATRIX", () => {
  it("lists the six routed engines including Naver and Brave with providers", () => {
    expect(AI_VISIBILITY_ENGINE_MATRIX.map((row) => row.engine)).toEqual([
      "chatgpt",
      "gemini",
      "google_ai_mode",
      "google_ai_overview",
      "naver",
      "brave",
    ]);
    expect(engineProvider("chatgpt")).toBe("litescrape");
    expect(engineProvider("naver")).toBe("scrappa");
    expect(engineProvider("brave")).toBe("scrappa");
    expect(engineProvider("chatgpt", { scrappaEnabled: true })).toBe("scrappa");
    expect(engineProvider("claude")).toBe("dataforseo");
  });

  it("marks the four app engines as Scrappa-capable and only Scrappa for the extras", () => {
    const byEngine = new Map(
      AI_VISIBILITY_ENGINE_MATRIX.map((row) => [row.engine, row]),
    );
    expect(byEngine.get("chatgpt")?.providers).toEqual([
      "litescrape",
      "scrappa",
    ]);
    expect(byEngine.get("naver")?.providers).toEqual(["scrappa"]);
  });
});

describe("summarizeEngineMatrix", () => {
  it("summarizes a run per engine with mention score and provider", () => {
    expect(summarizeEngineMatrix(previous)).toEqual({
      runId: "run-previous",
      createdAt: "2026-12-29T10:00:00.000Z",
      engines: [
        {
          engine: "chatgpt",
          label: "ChatGPT",
          provider: "litescrape",
          mentioned: true,
          score: 100,
          answers: 1,
          citedDomainCount: 3,
        },
        {
          engine: "gemini",
          label: "Gemini",
          provider: "litescrape",
          mentioned: false,
          score: 0,
          answers: 1,
          citedDomainCount: 2,
        },
      ],
    });
  });

  it("keeps an explicit provider and aggregates repeated answers per engine", () => {
    const run: WinbackRun = {
      runId: "run-naver",
      engines: [
        {
          engine: "naver",
          mentioned: true,
          citedDomains: ["shop.example.com"],
        },
        {
          engine: "chatgpt",
          mentioned: true,
          citedDomains: [],
          provider: "scrappa",
        },
        {
          engine: "chatgpt",
          mentioned: false,
          citedDomains: ["example.com"],
        },
      ],
    };
    const matrix = summarizeEngineMatrix(run, { scrappaEnabled: true });
    expect(matrix.createdAt).toBeNull();
    expect(matrix.engines[0]).toMatchObject({
      engine: "naver",
      label: "Naver",
      provider: "scrappa",
      mentioned: true,
      score: 100,
    });
    expect(matrix.engines[1]).toMatchObject({
      engine: "chatgpt",
      provider: "scrappa",
      mentioned: true,
      score: 50,
      answers: 2,
      citedDomainCount: 1,
    });
  });
});

describe("citationWinback", () => {
  it("lists domains lost overall and per engine, with the engine that lost them", () => {
    const result = citationWinback(previous, latest);
    expect(result.overall).toEqual([
      {
        domain: "docs.example.org",
        engine: "chatgpt",
        provider: "litescrape",
        engines: [{ engine: "chatgpt", provider: "litescrape" }],
      },
      {
        domain: "competitor.io",
        engine: "chatgpt",
        provider: "litescrape",
        engines: [{ engine: "chatgpt", provider: "litescrape" }],
      },
    ]);
    expect(result.byEngine).toEqual([
      {
        engine: "chatgpt",
        provider: "litescrape",
        domains: ["docs.example.org", "competitor.io"],
      },
      {
        engine: "gemini",
        provider: "litescrape",
        domains: ["example.com"],
      },
    ]);
  });

  it("treats an engine missing from the latest run as having lost every domain", () => {
    const previousWithBrave: WinbackRun = {
      runId: "prev",
      engines: [
        { engine: "brave", mentioned: true, citedDomains: ["lost.io"] },
        { engine: "gemini", mentioned: true, citedDomains: ["kept.io"] },
      ],
    };
    const latestWithoutBrave: WinbackRun = {
      runId: "latest",
      engines: [
        { engine: "gemini", mentioned: true, citedDomains: ["kept.io"] },
      ],
    };
    const result = citationWinback(previousWithBrave, latestWithoutBrave, {
      scrappaEnabled: true,
    });
    expect(result.overall).toEqual([
      {
        domain: "lost.io",
        engine: "brave",
        provider: "scrappa",
        engines: [{ engine: "brave", provider: "scrappa" }],
      },
    ]);
    expect(result.byEngine).toEqual([
      { engine: "brave", provider: "scrappa", domains: ["lost.io"] },
    ]);
  });

  it("reports the engines that lost a shared domain and hides domains no engine lost", () => {
    const shared: WinbackRun = {
      runId: "prev",
      engines: [
        { engine: "chatgpt", mentioned: true, citedDomains: ["gone.io"] },
        { engine: "gemini", mentioned: true, citedDomains: ["gone.io"] },
      ],
    };
    const none: WinbackRun = {
      runId: "latest",
      engines: [{ engine: "chatgpt", mentioned: false, citedDomains: [] }],
    };
    const result = citationWinback(shared, none);
    expect(result.overall).toHaveLength(1);
    expect(result.overall[0]?.engines.map((entry) => entry.engine)).toEqual([
      "chatgpt",
      "gemini",
    ]);
    expect(result.byEngine).toHaveLength(2);
  });
});
