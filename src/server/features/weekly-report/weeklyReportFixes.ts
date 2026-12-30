import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  listAuditIssues,
  listAuditPages,
} from "@/server/features/audit/repositories/auditResultsQueries";
import {
  buildFixPack,
  type FixPackFix,
  type FixPackIssue,
  type FixPackPage,
} from "@/server/features/audit/services/fixPacks";
import { getIssueDescriptor } from "@/shared/audit-issues";
import { AuditStatus } from "@/shared/audit-status";
import { AUDIT_ROWS_MAX_PAGE_SIZE } from "@/types/schemas/audit";
import { plural } from "./weeklyReportFormat";

const DAY_MS = 24 * 60 * 60 * 1000;
// An audit older than this isn't "this week" any more.
const AUDIT_MAX_AGE_MS = 30 * DAY_MS;
const TOP_FIX_SLOTS = 3;

type FixSlotIndex = 1 | 2 | 3;
type FixSlots = {
  [K in FixSlotIndex as `topFix${K}${"Title" | "Detail" | "Action"}`]: string;
};

/** Top Fixes section: the latest audit's ranked fixes, most important first. */
export type WeeklyReportTopFixesProps = FixSlots;

interface FixGroup {
  fix: FixPackFix;
  pages: Set<string>;
}

/** The project's latest completed audit when it finished within the report's
 *  freshness window. The audit summary and the Top Fixes section both start
 *  here. */
export async function latestCompletedAudit(projectId: string, now: Date) {
  const audits = await AuditRepository.getAuditsByProject(projectId);
  const audit = audits.find((row) => row.status === AuditStatus.Completed);
  if (
    !audit?.completedAt ||
    now.getTime() - Date.parse(audit.completedAt) > AUDIT_MAX_AGE_MS
  )
    return null;
  return {
    id: audit.id,
    completedAt: audit.completedAt,
    pagesCrawled: audit.pagesCrawled,
  };
}

/** The audit's top fixes as flat Loops event properties. Every field is ""
 *  when the project has no recent audit or the audit source fails, so the
 *  section is omitted instead of breaking the report. */
export async function loadTopFixesProps(
  projectId: string,
  now: Date,
): Promise<WeeklyReportTopFixesProps> {
  try {
    const audit = await latestCompletedAudit(projectId, now);
    if (!audit) return emptyProps();
    const [issues, pages] = await Promise.all([
      loadAllIssues(audit.id),
      loadAllPages(audit.id),
    ]);
    const pack = buildFixPack({ runId: audit.id, issues, pages });
    return packFixSlots(fixGroups(pack.fixes));
  } catch (error) {
    console.error("[weekly-report] top fixes section failed", {
      projectId,
      error,
    });
    return emptyProps();
  }
}

// A large audit has tens of thousands of issues and pages: page through the
// repository queries in batches instead of loading one unbounded result, as
// the audit fix-pack export does.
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

function emptyProps(): WeeklyReportTopFixesProps {
  return packFixSlots([]);
}

/** Fixes grouped by issue type in the pack's order, each counting the pages it
 *  touches. */
function fixGroups(fixes: readonly FixPackFix[]): FixGroup[] {
  const groups = new Map<string, FixGroup>();
  for (const fix of fixes) {
    const group = groups.get(fix.issueType) ?? {
      fix,
      pages: new Set<string>(),
    };
    group.pages.add(fix.pageUrl);
    groups.set(fix.issueType, group);
  }
  return [...groups.values()];
}

function fixSlot(group: FixGroup | undefined) {
  if (!group) return { title: "", detail: "", action: "" };
  return {
    title:
      getIssueDescriptor(group.fix.issueType)?.title ?? group.fix.issueType,
    detail: `Priority ${group.fix.priority} · ${group.fix.severity} · ${plural(group.pages.size, "page")}`,
    action: group.fix.instruction,
  };
}

function packFixSlots(groups: readonly FixGroup[]): WeeklyReportTopFixesProps {
  const [f1, f2, f3] = Array.from({ length: TOP_FIX_SLOTS }, (_, index) =>
    fixSlot(groups[index]),
  );
  return {
    topFix1Title: f1.title,
    topFix1Detail: f1.detail,
    topFix1Action: f1.action,
    topFix2Title: f2.title,
    topFix2Detail: f2.detail,
    topFix2Action: f2.action,
    topFix3Title: f3.title,
    topFix3Detail: f3.detail,
    topFix3Action: f3.action,
  };
}
