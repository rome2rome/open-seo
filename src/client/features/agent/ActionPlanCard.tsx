import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowSquareOutIcon,
  CaretDownIcon,
  DownloadSimpleIcon,
} from "@phosphor-icons/react";
import { Spinner } from "@/client/components/optic";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { exportAuditFixPack } from "@/serverFunctions/audit";
import type { ActionPlan, ActionPlanFix } from "@/shared/agentActionPlan";
import { safeHttpUrl } from "@/shared/safe-url";

/**
 * The agent's structured action plan: the audit's ranked fixes, most
 * important first, each with why it matters and how to verify it worked.
 * Approving the plan exports the whole ranked fix pack for the audit it came
 * from (the same signed download the OTTO Recommendations tab uses).
 */
export function ActionPlanCard({
  projectId,
  plan,
}: {
  projectId: string;
  plan: ActionPlan;
}) {
  const count = plan.fixes.length;
  return (
    <section className="agent-plan" aria-label="SEO action plan">
      <header className="agent-plan-head">
        <div>
          <h3>Action plan</h3>
          <p>
            {count === plan.total
              ? `${plan.total} fix${plan.total === 1 ? "" : "es"}`
              : `Top ${count} of ${plan.total} fixes`}{" "}
            · most important first
          </p>
        </div>
        <ApproveFixPackButton projectId={projectId} auditId={plan.auditId} />
      </header>
      {count === 0 ? (
        <p className="agent-plan-empty">This audit found no fixes to apply.</p>
      ) : (
        <ol className="agent-plan-list">
          {plan.fixes.map((fix) => (
            <ActionPlanItem
              key={`${fix.rank}-${fix.issueType}-${fix.pageUrl}`}
              fix={fix}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

function ActionPlanItem({ fix }: { fix: ActionPlanFix }) {
  const href = safeHttpUrl(fix.pageUrl);
  return (
    <li className="agent-plan-item">
      <header className="agent-plan-item-head">
        <span className="agent-plan-rank" aria-hidden>
          {fix.rank}
        </span>
        <div>
          <h4>{fix.issue}</h4>
          {href ? (
            <a href={href} target="_blank" rel="noreferrer" title={fix.pageUrl}>
              <span>{fix.pageUrl}</span>
              <ArrowSquareOutIcon aria-hidden />
            </a>
          ) : (
            <span className="agent-plan-url">{fix.pageUrl}</span>
          )}
          <p className="agent-plan-meta">
            Priority {fix.priority} · {fix.severity}
          </p>
        </div>
      </header>
      <p className="agent-plan-instruction">{fix.instruction}</p>
      {fix.suggestedValue ? (
        <code className="agent-plan-value" title={fix.suggestedValue}>
          {fix.suggestedValue}
        </code>
      ) : null}
      <dl className="agent-plan-proof">
        <div>
          <dt>Why it matters</dt>
          <dd>{fix.whyItMatters}</dd>
        </div>
        <div>
          <dt>How to verify it worked</dt>
          <dd>{fix.howToVerify}</dd>
        </div>
      </dl>
    </li>
  );
}

/** Approve the plan: export its audit's ranked fix pack as a signed download. */
function ApproveFixPackButton({
  projectId,
  auditId,
}: {
  projectId: string;
  auditId: string;
}) {
  const exportMutation = useMutation({
    mutationFn: (format: "markdown" | "json") =>
      exportAuditFixPack({ data: { projectId, auditId, format } }),
    onSuccess: (result) => {
      const url = safeHttpUrl(result.url);
      if (!url) {
        toast.error("The export link was invalid.");
        return;
      }
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      link.rel = "noreferrer";
      link.click();
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={exportMutation.isPending}
        render={<button type="button" className="o-btn o-btn-primary o-sm" />}
      >
        {exportMutation.isPending ? (
          <Spinner size="xs" />
        ) : (
          <DownloadSimpleIcon aria-hidden />
        )}
        <span className="o-t">Approve → export fix pack</span>
        <CaretDownIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-52 p-1.5">
        <DropdownMenuItem onClick={() => exportMutation.mutate("markdown")}>
          Markdown (.md)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => exportMutation.mutate("json")}>
          JSON (.json)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
