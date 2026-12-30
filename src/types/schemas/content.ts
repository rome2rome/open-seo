import { z } from "zod";

// ─── Server function input schemas ──────────────────────────────────────────

const headingCandidateSchema = z.object({
  text: z.string().min(1).max(500),
  frequency: z.number().int().nonnegative(),
  derivedFrom: z.array(z.string().max(500)).max(10),
});

const entityCandidateSchema = z.object({
  name: z.string().min(1).max(200),
  frequency: z.number().int().nonnegative(),
});

export const contentBriefSkeletonSchema = z.object({
  keyword: z.string().trim().min(1).max(300),
  locale: z.string().max(64).nullable(),
  h1: z.string().min(1).max(500),
  h2Candidates: z.array(headingCandidateSchema).max(20),
  entities: z.array(entityCandidateSchema).max(30),
  targetWordCount: z.number().int().positive().max(100_000),
  targetWordCountBasis: z.enum(["competitor_median", "default"]),
  competingHeadings: z.array(z.string().max(500)).max(20),
  resultsAnalyzed: z.number().int().nonnegative(),
  warnings: z.array(z.string().max(500)).max(20),
});

export const generateContentBriefSchema = z.object({
  projectId: z.string().min(1),
  keyword: z.string().trim().min(1).max(300),
  locale: z.string().trim().min(2).max(64).nullable().optional(),
});

export type GenerateContentBriefInput = z.input<
  typeof generateContentBriefSchema
>;

export const generateContentArticleSchema = z.object({
  projectId: z.string().min(1),
  brief: contentBriefSkeletonSchema,
});

export type GenerateContentArticleInput = z.input<
  typeof generateContentArticleSchema
>;
