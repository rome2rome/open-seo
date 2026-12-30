import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  CaretDownIcon,
  CheckCircleIcon,
  DownloadSimpleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import {
  SectionMessage,
  SkeletonRows,
  Spinner,
  fmtInt,
} from "@/client/components/optic";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { safeHttpUrl } from "@/shared/safe-url";
import { exportAuditFixPack, getAuditFixPack } from "@/serverFunctions/audit";
import { displayPath } from "@/client/features/audit/results/issueData";
import {
  PRIORITY_LABEL,
  groupRecommendedFixes,
} from "@/client/features/audit/results/fixPackView";
import { SeverityLabel, errorText } from "@/client/features/audit/display";

/**
 * OTTO Recommendations: the audit run as ranked fixes, most important first.
 * Each issue type is one section with its priority badge, instruction and
 * every affected page carrying the exact suggested value.
 */
export function OttoRecommendationsView({
  projectId,
  auditId,
  canonicalHost,
}: {
  projectId: string;
  auditId: string;
  canonicalHost: string;
}) {
  const query = useQuery({
    queryKey: ["audit-fix-pack", projectId, auditId],
    queryFn: () => getAuditFixPack({ data: { projectId, auditId } }),
  });

  if (query.isPending) {
    return <SkeletonRows label="Ranking this audit's fixes" rows={4} />;
  }
  if (query.isError) {
    return (
      <SectionMessage
        icon={WarningIcon}
        tone="bad"
        title="Couldn't load the OTTO recommendations"
        divider
        actions={
          <button
            type="button"
            className="o-btn o-btn-secondary o-sm"
            onClick={() => void query.refetch()}
          >
            <ArrowClockwiseIcon aria-hidden />
            Try again
          </button>
        }
      >
        {errorText(query.error, "Something went wrong. Try again in a moment.")}
      </SectionMessage>
    );
  }

  const fixes = query.data.fixes;
  const groups = groupRecommendedFixes(fixes);

  return (
    <div className="o-rec">
      <header className="o-rec-bar">
        <div>
          <h2 className="o-rec-heading">OTTO Recommendations</h2>
          <p className="o-rec-sub">
            Ranked by severity × affected pages — apply the most important fix
            first, with the suggested value on each page.
          </p>
        </div>
        <ExportFixPackButton
          projectId={projectId}
          auditId={auditId}
          disabled={fixes.length === 0}
        />
      </header>
      {groups.length === 0 ? (
        <SectionMessage
          icon={CheckCircleIcon}
          title="No fixable issues found"
          divider
        >
          Nothing in this audit needs an OTTO fix.
        </SectionMessage>
      ) : (
        <ol className="o-rec-list">
          {groups.map((group) => (
            <li key={group.issueType} className="o-rec-group">
              <header className="o-rec-group-head">
                <span
                  className="o-prio"
                  data-priority={group.priority}
                  title={PRIORITY_LABEL[group.priority]}
                >
                  P{group.priority}
                </span>
                <SeverityLabel severity={group.severity} />
                <span className="o-rec-count o-tnum">
                  {fmtInt(group.fixes.length)}{" "}
                  {group.fixes.length === 1 ? "page" : "pages"}
                </span>
                <span className="o-rec-when o-tnum">
                  {PRIORITY_LABEL[group.priority]}
                </span>
              </header>
              <h3 className="o-rec-title">{group.title}</h3>
              <p className="o-rec-instruction">{group.instruction}</p>
              <ul className="o-rec-fixes">
                {group.fixes.map((fix, index) => (
                  <li key={`${fix.pageUrl}-${index}`}>
                    <div className="o-url-main">
                      <a
                        href={fix.pageUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={fix.pageUrl}
                      >
                        <span>{displayPath(fix.pageUrl, canonicalHost)}</span>
                        <ArrowSquareOutIcon aria-hidden />
                      </a>
                    </div>
                    {fix.suggestedValue ? (
                      <code className="o-rec-value" title={fix.suggestedValue}>
                        {fix.suggestedValue}
                      </code>
                    ) : (
                      <span className="o-rec-none">
                        No automatic value — follow the instruction.
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Markdown or JSON of the ranked fix pack, from a signed download link. */
function ExportFixPackButton({
  projectId,
  auditId,
  disabled,
}: {
  projectId: string;
  auditId: string;
  disabled: boolean;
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
        disabled={disabled || exportMutation.isPending}
        render={<button type="button" className="o-btn o-btn-secondary o-sm" />}
      >
        {exportMutation.isPending ? (
          <Spinner size="xs" />
        ) : (
          <DownloadSimpleIcon aria-hidden />
        )}
        <span className="o-t">Export fix pack</span>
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
