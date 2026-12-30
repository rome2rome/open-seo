import { AppError } from "@/server/lib/errors";
import type { ContentBriefSkeleton } from "./briefs";

/**
 * Coverage report for an article scored against a brief skeleton. Scores are
 * 0-100. A section with no requirements (empty brief H2 list or entity list)
 * scores 100 because there is nothing to miss; overallScore blends H2 (50%),
 * entities (30%) and word count (20%).
 */
export interface CoverageSection {
  /** Brief requirements found in the article, in brief order. */
  matched: string[];
  /** Brief requirements not found in the article, in brief order. */
  missing: string[];
  /** Rounded percentage of requirements matched; 100 when there are none. */
  score: number;
}

export type WordCountStatus = "short" | "met" | "over";

export interface WordCountCoverage {
  actual: number;
  target: number;
  status: WordCountStatus;
  /** 100 when met or over; proportional to the target when short. */
  score: number;
}

export interface CoverageReport {
  overallScore: number;
  h2Coverage: CoverageSection;
  entityCoverage: CoverageSection;
  wordCount: WordCountCoverage;
  summary: string;
}

const H2_WEIGHT = 0.5;
const ENTITY_WEIGHT = 0.3;
const WORD_COUNT_WEIGHT = 0.2;
/** Word count within +/-10% of the target counts as met. */
const WORD_COUNT_TOLERANCE = 0.1;

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const H2_HEADING_PATTERN = /^ {0,3}##[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE_PATTERN = /^ {0,3}(```|~~~)/;

/** Removes fenced code blocks so their lines never count as headings or prose. */
function stripCodeFences(markdown: string): string {
  const kept: string[] = [];
  let openFence: string | null = null;
  for (const line of markdown.split("\n")) {
    const fence = FENCE_PATTERN.exec(line);
    if (openFence) {
      if (fence?.[1] === openFence) openFence = null;
      continue;
    }
    if (fence) {
      openFence = fence[1]!;
      continue;
    }
    kept.push(line);
  }
  return kept.join("\n");
}

/** Removes inline markdown syntax while keeping the visible text. */
function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/\*(?=\S)([^*]*?\S)\*/g, "$1")
    .replace(/(^|[\s(])_(?=\S)([^_]*?\S)_(?=$|[\s).,!?:;])/g, "$1$2")
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1");
}

/** Markdown to lowercase plain text with collapsed whitespace. */
function markdownToPlainText(markdown: string): string {
  return stripInlineMarkdown(stripCodeFences(markdown))
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*>[ \t]?/gm, "")
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, "")
    .replace(/^[ \t]*([-*_][ \t]*){3,}$/gm, " ")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Case-insensitive, whitespace-collapsed text without surrounding punctuation. */
function normalizePhrase(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, "")
    .trim();
}

function extractH2Headings(markdown: string): string[] {
  const headings: string[] = [];
  for (const line of stripCodeFences(markdown).split("\n")) {
    const match = H2_HEADING_PATTERN.exec(line);
    if (!match?.[1]) continue;
    const normalized = normalizePhrase(stripInlineMarkdown(match[1]));
    if (normalized) headings.push(normalized);
  }
  return headings;
}

function countWords(plainText: string): number {
  return plainText.match(WORD_PATTERN)?.length ?? 0;
}

function scoreSection(
  requirements: readonly string[],
  isCovered: (normalizedRequirement: string) => boolean,
): CoverageSection {
  const matched: string[] = [];
  const missing: string[] = [];
  for (const requirement of requirements) {
    if (typeof requirement !== "string") continue;
    const normalized = normalizePhrase(requirement);
    if (!normalized) continue;
    if (isCovered(normalized)) matched.push(requirement);
    else missing.push(requirement);
  }
  const total = matched.length + missing.length;
  return {
    matched,
    missing,
    score: total === 0 ? 100 : Math.round((100 * matched.length) / total),
  };
}

function scoreWordCount(actual: number, target: number): WordCountCoverage {
  const ratio = actual / target;
  const status: WordCountStatus =
    ratio < 1 - WORD_COUNT_TOLERANCE
      ? "short"
      : ratio > 1 + WORD_COUNT_TOLERANCE
        ? "over"
        : "met";
  return {
    actual,
    target,
    status,
    score:
      status === "short"
        ? Math.max(0, Math.min(99, Math.round(ratio * 100)))
        : 100,
  };
}

function buildSummary(
  h2Coverage: CoverageSection,
  entityCoverage: CoverageSection,
  wordCount: WordCountCoverage,
  overallScore: number,
): string {
  const h2Total = h2Coverage.matched.length + h2Coverage.missing.length;
  const entityTotal =
    entityCoverage.matched.length + entityCoverage.missing.length;
  return `Covered ${h2Coverage.matched.length}/${h2Total} H2 headings and ${entityCoverage.matched.length}/${entityTotal} entities; word count ${wordCount.actual}/${wordCount.target} (${wordCount.status}). Overall score: ${overallScore}.`;
}

function validateInputs(article: unknown, brief: unknown): void {
  if (typeof article !== "string") {
    throw new AppError(
      "VALIDATION_ERROR",
      "Article content must be a markdown string.",
    );
  }
  if (!brief || typeof brief !== "object") {
    throw new AppError(
      "VALIDATION_ERROR",
      "A content brief is required to score coverage.",
    );
  }
  const candidate = brief as Partial<ContentBriefSkeleton>;
  if (
    !Array.isArray(candidate.h2Candidates) ||
    !Array.isArray(candidate.entities)
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "The content brief must provide h2Candidates and entities.",
    );
  }
  if (
    typeof candidate.targetWordCount !== "number" ||
    !Number.isFinite(candidate.targetWordCount) ||
    candidate.targetWordCount <= 0
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "The content brief target word count must be a positive number.",
    );
  }
}

/**
 * Pure coverage scorer: compares an article in markdown against a brief
 * skeleton. Never throws on content edge cases (empty article, empty brief,
 * unusual markup); only non-string or malformed inputs raise AppError.
 */
export function scoreCoverage(
  article: string,
  brief: ContentBriefSkeleton,
): CoverageReport {
  validateInputs(article, brief);

  const h2Headings = extractH2Headings(article);
  const h2Coverage = scoreSection(
    brief.h2Candidates.map((candidate) => candidate.text),
    (requirement) =>
      h2Headings.some(
        (heading) => heading === requirement || heading.includes(requirement),
      ),
  );

  const plainText = markdownToPlainText(article);
  const entityCoverage = scoreSection(
    brief.entities.map((entity) => entity.name),
    (requirement) => plainText.includes(requirement),
  );

  const wordCount = scoreWordCount(
    countWords(plainText),
    brief.targetWordCount,
  );
  const overallScore = Math.round(
    h2Coverage.score * H2_WEIGHT +
      entityCoverage.score * ENTITY_WEIGHT +
      wordCount.score * WORD_COUNT_WEIGHT,
  );

  return {
    overallScore,
    h2Coverage,
    entityCoverage,
    wordCount,
    summary: buildSummary(h2Coverage, entityCoverage, wordCount, overallScore),
  };
}
