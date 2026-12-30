import { AuditTrigger } from "@/shared/audit-schedule";
import { AuditStatus } from "@/shared/audit-status";

export const COMPLETED_AUDIT = {
  id: "audit_1",
  projectId: "selected",
  trigger: AuditTrigger.Manual,
  scheduledFor: null,
  startedByUserId: "user_123",
  startUrl: "https://shop.example",
  status: AuditStatus.Completed,
  workflowInstanceId: null,
  config: "{}",
  pagesCrawled: 2,
  pagesTotal: 2,
  lighthouseTotal: 0,
  lighthouseCompleted: 0,
  lighthouseFailed: 0,
  currentPhase: "done",
  errorCode: null,
  errorDetail: null,
  failedPhase: null,
  startedAt: "2026-12-29T10:00:00.000Z",
  completedAt: "2026-12-29T10:05:00.000Z",
};
