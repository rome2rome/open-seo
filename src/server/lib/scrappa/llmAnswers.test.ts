import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ env: {} }));

const mocks = vi.hoisted(() => ({
  getOptionalEnvValue: vi.fn<(name: string) => Promise<string | undefined>>(),
}));

vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: mocks.getOptionalEnvValue,
}));

// Fixtures trimmed from the saved live probe
// (/root/.hermes/cache/scratch/llm-multi-probe.json); no network in tests.

const CHATGPT_RESULT = {
  engine: "chatgpt",
  success: true,
  data: {
    engine: "chatgpt",
    answer: {
      text: "Here are my recommendations.\n\n### 1. Lindex — Best overall\nLindex Bulgaria",
      length: 72,
    },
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
      {
        ref_id: "turn940330search1",
        title: "Детски дрехи | Kinderland",
        url: "https://kinderland.bg/",
        snippet: "",
        attribution: "kinderland.bg",
        pub_date: null,
        type: "search_result",
        cited: true,
      },
    ],
  },
  meta: { country: "bg" },
};

const GEMINI_RESULT = {
  engine: "gemini",
  success: true,
  data: {
    engine: "gemini",
    answer: {
      text: "Popular Bulgarian stores include Crazy Kids (`crazy-kids.bg`) and Kidsfashion.bg.",
      length: 78,
    },
    sources: [
      {
        title: "Next Bulgaria",
        url: "https://www.nextdirect.com/bg/bg",
        domain: "nextdirect.com",
        favicon:
          "https://t0.gstatic.com/faviconV2?url=https://www.nextdirect.com/",
        snippet: null,
        cited: false,
      },
      {
        title: "Kidsfashion.bg",
        url: "https://kidsfashion.bg/",
        domain: "Kidsfashion.bg",
        favicon: "https://t2.gstatic.com/faviconV2?url=https://kidsfashion.bg/",
        snippet: "Онлайн магазин за бебешки и детски дрехи",
        cited: true,
      },
      {
        title: "Crazy Kids",
        url: "https://crazy-kids.bg/",
        domain: "crazy-kids.bg",
        favicon: "https://t1.gstatic.com/faviconV2?url=https://crazy-kids.bg/",
        snippet: null,
        cited: true,
      },
    ],
    citations: [
      {
        start: 362,
        end: 512,
        text: "They feature major European and international labels.",
        source_urls: ["https://crazy-kids.bg/", "https://kidsfashion.bg/"],
      },
    ],
  },
  meta: { country: "bg" },
};

const AI_MODE_RESULT = {
  engine: "google_ai_mode",
  success: true,
  data: {
    engine: "google_ai_mode",
    answer: {
      text: "I would start with Next Bulgaria for durable everyday basics and Kidz.bg for local delivery.",
      length: 88,
    },
    sources: [
      {
        title: "Any recommendations where I can buy nice children clothes",
        url: "https://www.facebook.com",
        domain: "www.facebook.com",
        snippet:
          "What are the best online stores for kids' clothing in Bulgaria?",
        source_name: "Facebook",
      },
      {
        title: "Tochici — baby and children's clothing",
        url: "https://themall.bg",
        domain: "themall.bg",
        snippet: "TOCHITCI: BOCAL-C LTD brand",
        source_name: "The Mall",
      },
    ],
  },
};

const AI_OVERVIEW_RESULT = {
  engine: "google_ai_overview",
  success: true,
  data: {
    engine: "google_ai_overview",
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
      {
        title: "Next Bulgaria",
        url: "https://www.nextdirect.com",
        domain: "www.nextdirect.com",
        snippet: "Shop the latest women's, men's and children's fashion.",
        source_name: "Next Directory",
      },
    ],
  },
};

const MULTI_RESPONSE = {
  success: true,
  meta: {
    duration_ms: 12479,
    engines_requested: 4,
    billed_engines: 4,
    credits_charged: 4,
  },
  data: {
    results: [
      CHATGPT_RESULT,
      GEMINI_RESULT,
      AI_MODE_RESULT,
      AI_OVERVIEW_RESULT,
    ],
  },
};

// Naver fails its own entry for a country it cannot serve and is not billed.
const COUNTRY_UNSUPPORTED_RESPONSE = {
  success: true,
  meta: {
    duration_ms: 812,
    engines_requested: 2,
    billed_engines: 1,
    credits_charged: 1,
  },
  data: {
    results: [
      CHATGPT_RESULT,
      {
        engine: "naver",
        success: false,
        error: {
          type: "country_unsupported",
          message: "Naver does not serve this country.",
        },
        meta: { country: "bg" },
      },
    ],
  },
};

const EMPTY_RESPONSE = {
  success: true,
  meta: {
    duration_ms: 300,
    engines_requested: 0,
    billed_engines: 0,
    credits_charged: 0,
  },
  data: { results: [] },
};

beforeEach(() => {
  mocks.getOptionalEnvValue.mockImplementation(async (name) =>
    name === "SCRAPPA_API_KEY" ? "scrappa-test-key" : undefined,
  );
});

describe("Scrappa llm-answers multi request", () => {
  it("GETs /llm-answers/multi with prompt, engines, gl and hl", async () => {
    const { fetchScrappaLlmMulti, SCRAPPA_LLM_ENGINES } =
      await import("./llmAnswers");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MULTI_RESPONSE), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchScrappaLlmMulti({
      prompt: "детски дрехи онлайн",
      engines: [
        "chatgpt",
        "gemini",
        "google_ai_mode",
        "google_ai_overview",
        "chatgpt",
      ],
      country: "BG",
      language: "bg",
    });

    expect(SCRAPPA_LLM_ENGINES).toEqual([
      "chatgpt",
      "gemini",
      "google_ai_mode",
      "google_ai_overview",
      "naver",
      "brave",
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.origin + requestUrl.pathname).toBe(
      "https://scrappa.co/api/llm-answers/multi",
    );
    expect(requestUrl.searchParams.get("prompt")).toBe("детски дрехи онлайн");
    expect(requestUrl.searchParams.get("engines")).toBe(
      "chatgpt,gemini,google_ai_mode,google_ai_overview",
    );
    expect(requestUrl.searchParams.get("gl")).toBe("bg");
    expect(requestUrl.searchParams.get("hl")).toBe("bg");
    expect(new Headers(init?.headers).get("X-API-KEY")).toBe(
      "scrappa-test-key",
    );
    expect(result.billing).toEqual({
      path: ["ai_visibility", "scrappa", "llm_answers", "multi"],
      costUsd: expect.closeTo(4 * 0.0003),
    });
  });

  it("rejects an empty engine list before calling Scrappa", async () => {
    const { fetchScrappaLlmMulti } = await import("./llmAnswers");
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchScrappaLlmMulti({
        prompt: "coffee",
        engines: [],
        country: "us",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Scrappa llm-answers multi mapping", () => {
  it("reads a ChatGPT answer and keeps only cited sources", async () => {
    const { parseScrappaMulti } = await import("./llmAnswers");
    const payload = parseScrappaMulti(MULTI_RESPONSE);
    const chatgpt = payload.results[0]!;
    expect(chatgpt.success).toBe(true);
    if (!chatgpt.success) throw new Error("expected a successful result");
    expect(chatgpt.answer.text).toContain("Lindex");
    expect(chatgpt.answer.sources).toEqual([
      {
        url: "https://www.lindex.com/bg/kids",
        title: "Fashionable Kids' Clothing | Lindex",
        domain: "lindex.com",
        snippet: null,
        cited: true,
      },
      {
        url: "https://kinderland.bg/",
        title: "Детски дрехи | Kinderland",
        domain: "kinderland.bg",
        snippet: null,
        cited: true,
      },
    ]);
    expect(payload.creditsCharged).toBe(4);
  });

  it("reads a Gemini answer and derives domains from the URL", async () => {
    const { parseScrappaMulti } = await import("./llmAnswers");
    const gemini = parseScrappaMulti(MULTI_RESPONSE).results[1]!;
    if (!gemini.success) throw new Error("expected a successful result");
    expect(gemini.answer.sources).toEqual([
      {
        url: "https://kidsfashion.bg/",
        title: "Kidsfashion.bg",
        domain: "kidsfashion.bg",
        snippet: "Онлайн магазин за бебешки и детски дрехи",
        cited: true,
      },
      {
        url: "https://crazy-kids.bg/",
        title: "Crazy Kids",
        domain: "crazy-kids.bg",
        snippet: null,
        cited: true,
      },
    ]);
  });

  it("keeps every source for Google AI Mode and AI Overviews", async () => {
    const { parseScrappaMulti } = await import("./llmAnswers");
    const results = parseScrappaMulti(MULTI_RESPONSE).results;
    const aiMode = results[2]!;
    const aiOverview = results[3]!;
    if (!aiMode.success || !aiOverview.success)
      throw new Error("expected successful results");
    expect(aiMode.answer.sources.map((source) => source.url)).toEqual([
      "https://www.facebook.com",
      "https://themall.bg",
    ]);
    expect(aiMode.answer.sources[0]).toMatchObject({
      domain: "facebook.com",
      cited: false,
    });
    expect(aiOverview.answer.sources.map((source) => source.url)).toEqual([
      "https://www2.hm.com",
      "https://www.nextdirect.com",
    ]);
  });

  it("keeps a country_unsupported engine failure unbilled", async () => {
    const { fetchScrappaLlmMulti, isCountryUnsupported } =
      await import("./llmAnswers");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response(JSON.stringify(COUNTRY_UNSUPPORTED_RESPONSE), {
          status: 200,
        }),
      ),
    );

    const result = await fetchScrappaLlmMulti({
      prompt: "детски дрехи онлайн",
      engines: ["chatgpt", "naver"],
      country: "bg",
    });
    expect(result.data).toHaveLength(2);
    const failed = result.data[1]!;
    expect(failed).toMatchObject({
      engine: "naver",
      success: false,
      errorType: "country_unsupported",
    });
    expect(isCountryUnsupported(failed)).toBe(true);
    expect(result.billing.costUsd).toBeCloseTo(0.0003);
  });

  it("returns an empty result set at zero cost", async () => {
    const { fetchScrappaLlmMulti } = await import("./llmAnswers");
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(JSON.stringify(EMPTY_RESPONSE), { status: 200 }),
        ),
    );

    const result = await fetchScrappaLlmMulti({
      prompt: "coffee",
      engines: ["chatgpt"],
      country: "us",
    });
    expect(result.data).toEqual([]);
    expect(result.billing.costUsd).toBe(0);
  });

  it("rejects a payload without results", async () => {
    const { parseScrappaMulti } = await import("./llmAnswers");
    expect(() => parseScrappaMulti({ success: true, data: {} })).toThrowError(
      /unexpected response/,
    );
  });
});
