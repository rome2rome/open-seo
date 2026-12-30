/* eslint-disable max-lines -- full Scrappa engine matrix fixtures and provider tests */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ env: {} }));

const mocks = vi.hoisted(() => ({
  getOptionalEnvValue: vi.fn<(name: string) => Promise<string | undefined>>(),
  isHostedServerAuthMode: vi.fn<() => Promise<boolean>>(),
}));

vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: mocks.getOptionalEnvValue,
  isHostedServerAuthMode: mocks.isHostedServerAuthMode,
}));

import { customer } from "../services/aiVisibilityTestFixtures";
import {
  SCRAPPA_AI_ENGINES,
  parseScrappaAnswer,
  scrappa,
  scrappaServesEngine,
} from "./scrappa";
import {
  aiVisibilityEngineProvider,
  scrappaLlmAnswersEnabled,
} from "@/server/lib/provider-access";

// Trimmed from the saved live probe; no network in tests.
const CHATGPT_RESULT = {
  engine: "chatgpt",
  success: true,
  data: {
    answer: { text: "Try Lindex for everyday kids' clothes.", length: 39 },
    sources: [
      {
        ref_id: "turn940330search0",
        title: "Fashionable Kids' Clothing | Lindex",
        url: "https://www.lindex.com/bg/kids",
        snippet: "",
        attribution: "www.lindex.com",
        pub_date: null,
        type: "search_result",
        cited: true,
      },
      {
        ref_id: "turn940330search4",
        title: "Best Sellers in Kids Clothing | Lindex",
        url: "https://www.lindex.com/bg/kids/bestsellers?hl=en",
        snippet: "",
        attribution: "www.lindex.com",
        pub_date: null,
        type: "search_result",
        cited: false,
      },
    ],
  },
  meta: { country: "bg" },
};

const GEMINI_RESULT = {
  engine: "gemini",
  success: true,
  data: {
    answer: {
      text: "Popular Bulgarian stores include Crazy Kids (`crazy-kids.bg`).",
      length: 56,
    },
    sources: [
      {
        title: "Crazy Kids",
        url: "https://crazy-kids.bg/",
        domain: "crazy-kids.bg",
        favicon: "https://t1.gstatic.com/faviconV2",
        snippet: null,
        cited: true,
      },
    ],
  },
  meta: { country: "bg" },
};

const AI_OVERVIEW_RESULT = {
  engine: "google_ai_overview",
  success: true,
  data: {
    answer: {
      text: "The best online stores depend on whether you want international staples or local shops.",
      length: 87,
    },
    sources: [
      {
        title: "Детски дрехи и обувки | H&M BG",
        url: "https://www2.hm.com",
        domain: "www2.hm.com",
        snippet: "Разгледайте нашите стилни детски дрехи.",
        source_name: "H&M",
      },
    ],
  },
};

const BRAVE_RESULT = {
  engine: "brave",
  success: true,
  data: {
    answer: {
      text: "OpenSEO is a strong rank tracker for AI visibility.",
      length: 56,
    },
    sources: [
      {
        title: "OpenSEO",
        url: "https://openseo.so/pricing",
        domain: "openseo.so",
        cited: true,
      },
    ],
  },
  meta: { country: "bg" },
};

const MULTI_RESPONSE = {
  success: true,
  meta: {
    duration_ms: 12479,
    engines_requested: 3,
    billed_engines: 3,
    credits_charged: 3,
  },
  data: {
    results: [CHATGPT_RESULT, GEMINI_RESULT, AI_OVERVIEW_RESULT],
  },
};

const market = { locationCode: 2100, languageCode: "bg" };
const prompt = "детски дрехи онлайн";

const env: Record<string, string | undefined> = {};

function requestedUrl(call: Parameters<typeof fetch> | undefined) {
  const input = call?.[0];
  if (typeof input === "string") return new URL(input);
  if (input instanceof URL) return new URL(input);
  if (input instanceof Request) return new URL(input.url);
  throw new Error("No Scrappa request URL");
}

beforeEach(() => {
  for (const key of Object.keys(env)) delete env[key];
  env.SCRAPPA_API_KEY = "scrappa-test-key";
  mocks.getOptionalEnvValue.mockImplementation(async (name) => env[name]);
  mocks.isHostedServerAuthMode.mockResolvedValue(false);
});

describe("Scrappa AI engine matrix", () => {
  it("exposes the six engines Scrappa's llm-answers serves", () => {
    expect(SCRAPPA_AI_ENGINES).toEqual([
      "chatgpt",
      "gemini",
      "google_ai_mode",
      "google_ai_overview",
      "naver",
      "brave",
    ]);
    for (const engine of SCRAPPA_AI_ENGINES) {
      expect(scrappaServesEngine(engine)).toBe(true);
    }
    expect(scrappaServesEngine("claude")).toBe(false);
    expect(scrappaServesEngine("perplexity")).toBe(false);
  });

  it("routes LiteScrape's four engines by default and Naver/Brave to Scrappa", async () => {
    expect(await scrappaLlmAnswersEnabled()).toBe(false);
    expect(await aiVisibilityEngineProvider("chatgpt")).toBe("litescrape");
    expect(await aiVisibilityEngineProvider("gemini")).toBe("litescrape");
    expect(await aiVisibilityEngineProvider("google_ai_overview")).toBe(
      "litescrape",
    );
    expect(await aiVisibilityEngineProvider("google_ai_mode")).toBe(
      "litescrape",
    );
    expect(await aiVisibilityEngineProvider("naver")).toBe("scrappa");
    expect(await aiVisibilityEngineProvider("brave")).toBe("scrappa");
    expect(await aiVisibilityEngineProvider("claude")).toBeNull();
    expect(await aiVisibilityEngineProvider("perplexity")).toBeNull();
  });

  it("routes every Scrappa engine to Scrappa when AI_VISIBILITY_PROVIDER=scrappa", async () => {
    env.AI_VISIBILITY_PROVIDER = "scrappa";
    expect(await scrappaLlmAnswersEnabled()).toBe(true);
    for (const engine of SCRAPPA_AI_ENGINES) {
      expect(await aiVisibilityEngineProvider(engine)).toBe("scrappa");
    }
  });

  it("returns null for Naver and Brave without a Scrappa key", async () => {
    delete env.SCRAPPA_API_KEY;
    expect(await aiVisibilityEngineProvider("naver")).toBeNull();
    expect(await aiVisibilityEngineProvider("chatgpt")).toBe("litescrape");
    env.AI_VISIBILITY_PROVIDER = "scrappa";
    expect(await scrappaLlmAnswersEnabled()).toBe(false);
    expect(await aiVisibilityEngineProvider("chatgpt")).toBe("litescrape");
  });
});

describe("Scrappa AI answer parsing", () => {
  it("maps a successful engine result onto ParsedAiAnswer", () => {
    const parsed = parseScrappaAnswer({
      engine: "chatgpt",
      success: true,
      answer: {
        engine: "chatgpt",
        text: "Try **Lindex** for everyday kids' clothes.",
        sources: [
          {
            url: "https://www.lindex.com/bg/kids",
            title: "Lindex",
            domain: "lindex.com",
            snippet: null,
            cited: true,
          },
        ],
      },
    });
    expect(parsed).toEqual({
      answerMarkdown: "Try **Lindex** for everyday kids' clothes.",
      answerText: "Try Lindex for everyday kids' clothes.",
      citations: [
        {
          url: "https://www.lindex.com/bg/kids",
          domain: "lindex.com",
          title: "Lindex",
          position: 1,
        },
      ],
      collectedAt: null,
    });
  });

  it("treats an empty Google AI Overview answer as an empty answer", () => {
    expect(
      parseScrappaAnswer({
        engine: "google_ai_overview",
        success: true,
        answer: { engine: "google_ai_overview", text: "  ", sources: [] },
      }),
    ).toEqual({
      answerMarkdown: null,
      answerText: "",
      citations: [],
      collectedAt: null,
    });
  });

  it("returns null for a failed engine result", () => {
    expect(
      parseScrappaAnswer({
        engine: "naver",
        success: false,
        errorType: "country_unsupported",
        errorMessage: "Naver does not serve this country.",
      }),
    ).toBeNull();
  });
});

describe("Scrappa AI visibility provider", () => {
  it("collects several engines for one prompt in a single multi call", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MULTI_RESPONSE), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const results = await scrappa.live(
      customer,
      market,
      [
        { tag: "a", prompt, engine: "chatgpt" },
        { tag: "b", prompt, engine: "gemini" },
        { tag: "c", prompt, engine: "google_ai_overview" },
      ],
      undefined,
      () => true,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestUrl = requestedUrl(fetchMock.mock.calls[0]);
    expect(requestUrl.origin + requestUrl.pathname).toBe(
      "https://scrappa.co/api/llm-answers/multi",
    );
    expect(requestUrl.searchParams.get("engines")).toBe(
      "chatgpt,gemini,google_ai_overview",
    );
    expect(requestUrl.searchParams.get("gl")).toBe("bg");
    expect(results).toHaveLength(3);
    for (const result of results) {
      expect(result.status).toBe("fulfilled");
      if (result.status !== "fulfilled") continue;
      expect(result.value).toMatchObject({
        status: "completed",
        answer: { collectedAt: null },
      });
    }
    const chatgpt = results[0];
    if (
      chatgpt.status === "fulfilled" &&
      chatgpt.value.status === "completed"
    ) {
      expect(chatgpt.value.answer.citations).toEqual([
        {
          url: "https://www.lindex.com/bg/kids",
          domain: "lindex.com",
          title: "Fashionable Kids' Clothing | Lindex",
          position: 1,
        },
      ]);
    }
  });

  it("collects Naver and Brave answers and citations in one multi call", async () => {
    const response = {
      success: true,
      meta: {
        duration_ms: 900,
        engines_requested: 2,
        billed_engines: 2,
        credits_charged: 2,
      },
      data: {
        results: [
          {
            engine: "naver",
            success: true,
            data: {
              answer: {
                text: "Naver AI recommends **OpenSEO** for rank tracking.",
              },
              sources: [
                {
                  title: "OpenSEO",
                  url: "https://openseo.so/",
                  domain: "openseo.so",
                  cited: true,
                },
              ],
            },
          },
          BRAVE_RESULT,
        ],
      },
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(response), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const results = await scrappa.live(
      customer,
      market,
      [
        { tag: "a", prompt, engine: "naver" },
        { tag: "b", prompt, engine: "brave" },
      ],
      undefined,
      () => true,
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const url = requestedUrl(fetchMock.mock.calls[0]);
    expect(url.searchParams.get("engines")).toBe("naver,brave");
    for (const result of results) {
      expect(result.status).toBe("fulfilled");
      if (result.status !== "fulfilled" || result.value.status !== "completed")
        continue;
      const citation = result.value.answer.citations[0];
      expect(citation).toMatchObject({
        domain: "openseo.so",
        position: 1,
      });
      expect(citation?.url).toContain("openseo.so");
      expect(result.value.answer.answerText).toContain("OpenSEO");
    }
  });

  it("fails a country_unsupported engine explicitly without charging it", async () => {
    const response = {
      success: true,
      meta: {
        duration_ms: 900,
        engines_requested: 2,
        billed_engines: 1,
        credits_charged: 1,
      },
      data: {
        results: [
          CHATGPT_RESULT,
          {
            engine: "gemini",
            success: false,
            error: {
              type: "country_unsupported",
              message: "Gemini does not serve this country.",
            },
          },
        ],
      },
    };
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(JSON.stringify(response), { status: 200 }),
        ),
    );

    const results = await scrappa.live(
      customer,
      market,
      [
        { tag: "a", prompt, engine: "chatgpt" },
        { tag: "b", prompt, engine: "gemini" },
      ],
      undefined,
      () => true,
    );

    expect(results[0]?.status).toBe("fulfilled");
    expect(results[1]).toMatchObject({
      status: "fulfilled",
      value: {
        status: "failed",
        code: "VALIDATION_ERROR",
        retryable: false,
        charged: false,
        providerCode: "country_unsupported",
      },
    });
  });

  it("rejects an engine Scrappa does not serve instead of falling back", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const results = await scrappa.live(
      customer,
      market,
      [{ tag: "a", prompt, engine: "claude" }],
      undefined,
      () => true,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(results[0]).toMatchObject({
      status: "rejected",
      reason: { code: "VALIDATION_ERROR" },
    });
  });

  it("refuses queued submit and poll: Scrappa serves live runs only", async () => {
    await expect(
      scrappa.submit(
        customer,
        market,
        { engine: "chatgpt", tasks: [{ tag: "a", prompt }] },
        () => {},
      ),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    await expect(
      scrappa.poll({
        tag: "a",
        taskId: "task",
        costUsd: 0,
        attempts: 1,
        engine: "chatgpt",
      }),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});
