import type {
  ContentBriefResult,
  ContentBriefSkeleton,
} from "@/server/features/content/briefs";
import type {
  CoverageReport,
  WordCountStatus,
} from "@/server/features/content/coverage";

/** One ranked candidate (H2 heading or entity) as the view lists it. */
export interface BriefCandidateView {
  text: string;
  /** Supporting count under the candidate, e.g. "In 4 competing headings". */
  detail: string | null;
}

/** The notice shown when LLM enrichment is off or failed. */
export interface BriefNoticeView {
  tone: "info" | "warn";
  title: string;
  message: string;
}

/** The content brief as the screen renders it, enriched or skeleton. */
export interface BriefView {
  keyword: string;
  h1: string;
  h2: BriefCandidateView[];
  entities: BriefCandidateView[];
  targetWordCount: number;
  targetWordCountNote: string;
  warnings: string[];
  resultsAnalyzed: number;
  enriched: boolean;
  notice: BriefNoticeView | null;
}

export type CoverageTone = "good" | "fair" | "poor";

/** One line of the coverage report: a score plus what matched and missed. */
export interface CoverageRowView {
  key: "h2" | "entity" | "wordCount";
  label: string;
  score: number;
  detail: string;
  matched: string[];
  missing: string[];
}

const ENRICHED_WORD_COUNT_NOTE = "Set by the LLM brief";

function competingHeadingsDetail(frequency: number): string {
  return frequency === 1
    ? "In 1 competing heading"
    : `In ${frequency} competing headings`;
}

function snippetsDetail(frequency: number): string {
  return frequency === 1
    ? "Mentioned in 1 snippet"
    : `Mentioned in ${frequency} snippets`;
}

/** What the target word count was derived from, in words. */
export function wordCountBasisNote(
  basis: ContentBriefSkeleton["targetWordCountBasis"],
): string {
  return basis === "competitor_median"
    ? "Median of competing pages"
    : "Default target — competitor word counts were unavailable";
}

/**
 * One shape for both brief results: the enriched brief's LLM outline when
 * there is one, otherwise the SERP skeleton with its per-candidate evidence
 * and a notice explaining why enrichment is missing.
 */
export function buildBriefView(result: ContentBriefResult): BriefView {
  const { skeleton } = result;
  const warnings = [...skeleton.warnings];
  if (result.status === "enriched") {
    return {
      keyword: skeleton.keyword,
      h1: result.brief.h1,
      h2: result.brief.h2.map((text) => ({ text, detail: null })),
      entities: result.brief.entities.map((name) => ({
        text: name,
        detail: null,
      })),
      targetWordCount: result.brief.targetWordCount,
      targetWordCountNote: ENRICHED_WORD_COUNT_NOTE,
      warnings,
      resultsAnalyzed: skeleton.resultsAnalyzed,
      enriched: true,
      notice: null,
    };
  }
  return {
    keyword: skeleton.keyword,
    h1: skeleton.h1,
    h2: skeleton.h2Candidates.map((candidate) => ({
      text: candidate.text,
      detail: competingHeadingsDetail(candidate.frequency),
    })),
    entities: skeleton.entities.map((entity) => ({
      text: entity.name,
      detail: snippetsDetail(entity.frequency),
    })),
    targetWordCount: skeleton.targetWordCount,
    targetWordCountNote: wordCountBasisNote(skeleton.targetWordCountBasis),
    warnings,
    resultsAnalyzed: skeleton.resultsAnalyzed,
    enriched: false,
    notice: {
      tone: result.reason === "needs_openrouter_key" ? "info" : "warn",
      title: "LLM enrichment is unavailable",
      message: result.message,
    },
  };
}

/**
 * The brief the article generator and coverage scorer run against: the LLM
 * outline the screen shows when the brief was enriched, otherwise the SERP
 * skeleton unchanged. Enriched items carry no SERP frequency, so they are
 * sent with a zero count and no source headings.
 */
export function briefForArticle(
  result: ContentBriefResult,
): ContentBriefSkeleton {
  if (result.status === "unavailable") return result.skeleton;
  const { brief, skeleton } = result;
  return {
    ...skeleton,
    h1: brief.h1,
    h2Candidates: brief.h2.map((text) => ({
      text,
      frequency: 0,
      derivedFrom: [],
    })),
    entities: brief.entities.map((name) => ({ name, frequency: 0 })),
    targetWordCount: brief.targetWordCount,
    competingHeadings: [...brief.competingHeadings],
  };
}

/** The word count status as the coverage row words it. */
export function wordCountStatusLabel(status: WordCountStatus): string {
  if (status === "short") return "Short of target";
  if (status === "met") return "On target";
  return "Over target";
}

function coverageSectionDetail(
  matched: number,
  total: number,
  verb: "covered" | "mentioned",
): string {
  return total === 0
    ? "No requirements in the brief"
    : `${matched} of ${total} ${verb}`;
}

/** Overall and per-section scores as rows, H2 first, then entities, then length. */
export function coverageRows(report: CoverageReport): CoverageRowView[] {
  const { h2Coverage, entityCoverage, wordCount } = report;
  return [
    {
      key: "h2",
      label: "H2 headings",
      score: h2Coverage.score,
      detail: coverageSectionDetail(
        h2Coverage.matched.length,
        h2Coverage.matched.length + h2Coverage.missing.length,
        "covered",
      ),
      matched: [...h2Coverage.matched],
      missing: [...h2Coverage.missing],
    },
    {
      key: "entity",
      label: "Entities",
      score: entityCoverage.score,
      detail: coverageSectionDetail(
        entityCoverage.matched.length,
        entityCoverage.matched.length + entityCoverage.missing.length,
        "mentioned",
      ),
      matched: [...entityCoverage.matched],
      missing: [...entityCoverage.missing],
    },
    {
      key: "wordCount",
      label: "Word count",
      score: wordCount.score,
      detail: `${wordCount.actual} of ${wordCount.target} words (${wordCountStatusLabel(wordCount.status).toLowerCase()})`,
      matched: [],
      missing: [],
    },
  ];
}

/** Score band for colouring: 80 and up good, 50 and up fair, below poor. */
export function coverageTone(score: number): CoverageTone {
  if (score >= 80) return "good";
  if (score >= 50) return "fair";
  return "poor";
}

/** Download name for the generated article, from the brief's keyword. */
export function articleFilename(keyword: string): string {
  const slug = keyword
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  return `${slug || "content"}-article.md`;
}
