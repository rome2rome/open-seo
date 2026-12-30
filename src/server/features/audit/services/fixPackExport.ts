/**
 * Audit fix-pack export: loads one audit run's pages and issues through the
 * audit repositories, builds the ranked fix pack and serves it as markdown or
 * JSON. Wired like the AI Visibility export: a server function returns a
 * download link, and the `/api/audit/fix-pack/download` route answers it
 * after the same member/project/auth checks.
 */
import { z } from "zod";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  listAuditIssues,
  listAuditPages,
} from "@/server/features/audit/repositories/auditResultsQueries";
import { getAccessibleProject } from "@/server/features/projects/services/projects";
import { AppError } from "@/server/lib/errors";
import {
  AUDIT_ROWS_MAX_PAGE_SIZE,
  type ExportAuditFixPackInput,
} from "@/types/schemas/audit";
import {
  buildFixPack,
  renderFixPackJson,
  renderFixPackMarkdown,
  type FixPack,
  type FixPackFormat,
  type FixPackIssue,
  type FixPackPage,
} from "./fixPacks";

async function requireAudit(auditId: string, projectId: string) {
  const audit = await AuditRepository.getAuditForProject(auditId, projectId);
  if (!audit) throw new AppError("NOT_FOUND");
  return audit;
}

// A large audit has tens of thousands of issues and pages: page through the
// repository queries in batches instead of loading one unbounded result.
async function loadAllIssues(auditId: string): Promise<FixPackIssue[]> {
  const issues: FixPackIssue[] = [];
  for (let page = 1; ; page += 1) {
    const batch = await listAuditIssues(auditId, {
      page,
      pageSize: AUDIT_ROWS_MAX_PAGE_SIZE,
    });
    for (const row of batch) {
      issues.push({
        pageUrl: row.pageUrl,
        issueType: row.issueType,
        detailsJson: row.detailsJson,
      });
    }
    if (batch.length < AUDIT_ROWS_MAX_PAGE_SIZE) return issues;
  }
}

async function loadAllPages(auditId: string): Promise<FixPackPage[]> {
  const pages: FixPackPage[] = [];
  for (let page = 1; ; page += 1) {
    const { rows } = await listAuditPages(auditId, {
      page,
      pageSize: AUDIT_ROWS_MAX_PAGE_SIZE,
      sort: "url",
      order: "asc",
      status: "all",
      fetchClass: "all",
      missingAlt: "all",
    });
    for (const row of rows) {
      pages.push({
        url: row.url,
        title: row.title,
        metaDescription: row.metaDescription,
        h1Count: row.h1Count,
        wordCount: row.wordCount,
        imagesTotal: row.imagesTotal,
        imagesMissingAlt: row.imagesMissingAlt,
        statusCode: row.statusCode,
        responseTimeMs: row.responseTimeMs,
        crawlDepth: row.crawlDepth,
        isIndexable: row.isIndexable,
      });
    }
    if (rows.length < AUDIT_ROWS_MAX_PAGE_SIZE) return pages;
  }
}

/** Builds one audit run's ranked fix pack from the stored pages and issues. */
async function loadFixPack(auditId: string): Promise<FixPack> {
  const [issues, pages] = await Promise.all([
    loadAllIssues(auditId),
    loadAllPages(auditId),
  ]);
  return buildFixPack({ runId: auditId, issues, pages });
}

function fixPackFilename(runId: string, format: FixPackFormat): string {
  const safeId = runId.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `fix-pack-${safeId}.${format === "json" ? "json" : "md"}`;
}

/** The audit run's ranked fix pack for the OTTO Recommendations view. */
export async function getFixPack(
  auditId: string,
  projectId: string,
): Promise<FixPack> {
  const audit = await requireAudit(auditId, projectId);
  return loadFixPack(audit.id);
}

/** Returns the signed download link the client opens for a fix pack. */
export async function exportFixPack(
  input: ExportAuditFixPackInput,
  baseUrl: string,
) {
  await requireAudit(input.auditId, input.projectId);
  const url = new URL("/api/audit/fix-pack/download", baseUrl);
  url.searchParams.set("projectId", input.projectId);
  url.searchParams.set("auditId", input.auditId);
  url.searchParams.set("format", input.format);
  return {
    url: url.toString(),
    format: input.format,
    filename: fixPackFilename(input.auditId, input.format),
  };
}

const downloadQuerySchema = z.object({
  projectId: z.string().min(1),
  auditId: z.string().min(1),
  format: z.enum(["markdown", "json"]).default("markdown"),
});

function fixPackResponse(pack: FixPack, format: FixPackFormat): Response {
  const body =
    format === "json" ? renderFixPackJson(pack) : renderFixPackMarkdown(pack);
  return new Response(body, {
    headers: {
      "Content-Type":
        format === "json"
          ? "application/json; charset=utf-8"
          : "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fixPackFilename(pack.runId, format)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function handleFixPackDownload(
  request: Request,
): Promise<Response> {
  if (request.method !== "GET")
    return new Response("Method not allowed", { status: 405 });
  const query = downloadQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return new Response("Not found", { status: 404 });
  let auth;
  try {
    auth = await resolveUserContextFromHeaders(request.headers);
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }
  const project = await getAccessibleProject(auth, query.data.projectId);
  if (!project) return new Response("Not found", { status: 404 });
  const audit = await AuditRepository.getAuditForProject(
    query.data.auditId,
    query.data.projectId,
  );
  if (!audit) return new Response("Not found", { status: 404 });
  const pack = await loadFixPack(audit.id);
  return fixPackResponse(pack, query.data.format);
}
