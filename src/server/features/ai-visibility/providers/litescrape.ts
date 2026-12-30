import { z } from "zod";
import { meterProviderCalls } from "@/server/billing/search";
import { postLitescrape } from "@/server/lib/litescrape/client";
import { LITESCRAPE_USD_PER_REQUEST } from "@/server/lib/litescrape/pricing";
import { AppError } from "@/server/lib/errors";
import type { AiEngine } from "@/shared/ai-visibility";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import {
  markdownToText,
  type AiCitation,
  type ParsedAiAnswer,
} from "./aiEvidence";
import type { AiSearchProvider, Answer } from "./search";

/** Engines LiteScrape answers directly; Claude/Perplexity stay on DataForSEO. */
const LITESCRAPE_AI_ENGINES: ReadonlySet<AiEngine> = new Set([
  "chatgpt",
  "gemini",
  "google_ai_overview",
  "google_ai_mode",
]);

export function litescrapeServesEngine(engine: AiEngine): boolean {
  return LITESCRAPE_AI_ENGINES.has(engine);
}

interface Market {
  locationCode: number;
  languageCode: string;
}

export function litescrapeRequest(
  engine: AiEngine,
  prompt: string,
  market: Market,
): { path: string; body: Record<string, unknown> } {
  const gl = getIsoCountryCode(market.locationCode);
  const hl = market.languageCode;
  switch (engine) {
    case "google_ai_overview":
      return {
        path: "/api/google/ai-overview",
        body: { q: prompt, gl, hl },
      };
    case "google_ai_mode":
      return { path: "/api/google/ai-mode", body: { q: prompt, gl, hl } };
    case "gemini":
      return {
        path: "/api/google/gemini",
        body: { prompt, hl, include_citations: true },
      };
    case "chatgpt":
      return {
        path: "/api/chatgpt/chat/completions",
        body: {
          model: "chatgpt",
          messages: [{ role: "user", content: prompt }],
        },
      };
    default:
      throw new AppError(
        "INTERNAL_ERROR",
        `LiteScrape cannot collect ${engine}`,
      );
  }
}

const blockSchema = z
  .object({
    type: z.string().nullish(),
    snippet: z.string().nullish(),
    text: z.string().nullish(),
    list: z
      .array(
        z
          .object({
            title: z.string().nullish(),
            snippet: z.string().nullish(),
          })
          .passthrough(),
      )
      .nullish(),
  })
  .passthrough();

const referenceSchema = z
  .object({
    index: z.number().nullish(),
    link: z.string().nullish(),
    url: z.string().nullish(),
    title: z.string().nullish(),
    source: z.string().nullish(),
  })
  .passthrough();

type Block = z.infer<typeof blockSchema>;
type Reference = z.infer<typeof referenceSchema>;

function blockText(block: Block): string {
  return (block.text ?? block.snippet ?? "").trim();
}

export function blocksToMarkdown(blocks: Block[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    const text = blockText(block);
    if (block.type === "heading" && text) {
      parts.push(`## ${text}`);
      continue;
    }
    if (block.list?.length) {
      const items = block.list
        .map((item) => {
          const title = (item.title ?? "").trim();
          const snippet = (item.snippet ?? "").trim();
          const body = [title, snippet].filter(Boolean).join(" ");
          return body ? `- ${body}` : "";
        })
        .filter(Boolean);
      if (items.length) parts.push(items.join("\n"));
      continue;
    }
    if (text) parts.push(text);
  }
  return parts.join("\n\n");
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function citationsFromReferences(references: Reference[]): AiCitation[] {
  const citations: AiCitation[] = [];
  for (const [position, reference] of references.entries()) {
    const url = reference.link ?? reference.url;
    if (!url) continue;
    citations.push({
      url,
      domain: hostnameOf(url),
      title: reference.title ?? reference.source ?? null,
      position: (reference.index ?? position) + 1,
    });
  }
  return citations;
}

function completed(markdown: string, citations: AiCitation[]): ParsedAiAnswer {
  const answerText = markdownToText(markdown);
  return markdown.trim()
    ? { answerMarkdown: markdown, answerText, citations, collectedAt: null }
    : {
        answerMarkdown: null,
        answerText: "",
        citations: [],
        collectedAt: null,
      };
}

const emptyAnswer: ParsedAiAnswer = {
  answerMarkdown: null,
  answerText: "",
  citations: [],
  collectedAt: null,
};

/**
 * Normalize one LiteScrape answer into the app's ParsedAiAnswer. Returns null
 * when the payload is unreadable; an engine that served no answer (Google
 * showed no AI Overview) is a readable empty answer, like DataForSEO's.
 */
export function parseLitescrapeAnswer(
  engine: AiEngine,
  json: unknown,
): ParsedAiAnswer | null {
  if (!json || typeof json !== "object") return null;
  const record = json as Record<string, unknown>;

  if (engine === "google_ai_overview") {
    if (record.ai_overview == null) return emptyAnswer;
    const parsed = z
      .object({
        text_blocks: z.array(blockSchema).nullish(),
        references: z.array(referenceSchema).nullish(),
      })
      .passthrough()
      .safeParse(record.ai_overview);
    if (!parsed.success) return null;
    return completed(
      blocksToMarkdown(parsed.data.text_blocks ?? []),
      citationsFromReferences(parsed.data.references ?? []),
    );
  }

  if (engine === "google_ai_mode") {
    if (!("text_blocks" in record)) return null;
    const parsed = z
      .object({
        text_blocks: z.array(blockSchema).nullish(),
        references: z.array(referenceSchema).nullish(),
      })
      .passthrough()
      .safeParse(record);
    if (!parsed.success) return null;
    return completed(
      blocksToMarkdown(parsed.data.text_blocks ?? []),
      citationsFromReferences(parsed.data.references ?? []),
    );
  }

  if (engine === "gemini") {
    if (!("text" in record)) return null;
    const parsed = z
      .object({
        text: z.string().nullish(),
        citations: z.array(referenceSchema).nullish(),
      })
      .passthrough()
      .safeParse(record);
    if (!parsed.success) return null;
    return completed(
      parsed.data.text ?? "",
      citationsFromReferences(parsed.data.citations ?? []),
    );
  }

  if (engine === "chatgpt") {
    if (!("choices" in record)) return null;
    const parsed = z
      .object({
        choices: z
          .array(
            z
              .object({
                message: z
                  .object({ content: z.string().nullish() })
                  .passthrough()
                  .nullish(),
              })
              .passthrough(),
          )
          .nullish(),
        citations: z.array(referenceSchema).nullish(),
      })
      .passthrough()
      .safeParse(record);
    if (!parsed.success) return null;
    const content = parsed.data.choices?.[0]?.message?.content ?? "";
    return completed(
      content,
      citationsFromReferences(parsed.data.citations ?? []),
    );
  }

  return null;
}

function billingPath(path: string) {
  return [
    "ai_visibility",
    "litescrape",
    ...path.replace(/^\/api\//, "").split("/"),
  ];
}

/**
 * LiteScrape AI visibility: live answers only. ChatGPT, Gemini, Google AI
 * Overview and Google AI Mode are one LiteScrape request each ($0.00015).
 * Scheduled (queued) runs stay on DataForSEO/Cloro because a queued provider
 * must persist a polling task.
 */
export const litescrape: AiSearchProvider = {
  live(customer, market, tasks, research) {
    return meterProviderCalls<Answer>(
      research ?? {
        customer,
        provider: "litescrape",
        creditFeature: "ai_prompt_responses",
      },
      tasks.map((task) => ({
        estimatedUsd: LITESCRAPE_USD_PER_REQUEST,
        execute: async () => {
          const { path, body } = litescrapeRequest(
            task.engine,
            task.prompt,
            market,
          );
          const { json, billed } = await postLitescrape(path, body, {
            ...(research
              ? { timeoutMs: Math.max(1, research.deadline - Date.now()) }
              : {}),
          });
          const answer = parseLitescrapeAnswer(task.engine, json);
          if (!answer) {
            throw new AppError(
              "INTERNAL_ERROR",
              "LiteScrape returned an invalid answer",
              { kind: "invalid_response" },
            );
          }
          return {
            data: { status: "completed", answer } as const,
            billing: {
              path: billingPath(path),
              costUsd: billed ? LITESCRAPE_USD_PER_REQUEST : 0,
            },
          };
        },
      })),
    );
  },
  submit() {
    return Promise.reject(
      new AppError(
        "INTERNAL_ERROR",
        "LiteScrape AI visibility serves live runs only.",
      ),
    );
  },
  poll() {
    return Promise.reject(
      new AppError(
        "INTERNAL_ERROR",
        "LiteScrape AI visibility serves live runs only.",
      ),
    );
  },
};
