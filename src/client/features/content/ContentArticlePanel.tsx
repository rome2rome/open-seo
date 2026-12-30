import { useMutation } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowClockwiseIcon,
  CheckIcon,
  DownloadSimpleIcon,
  InfoIcon,
  NotePencilIcon,
  SparkleIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import { MARKDOWN_COMPONENTS } from "@/client/components/Markdown";
import {
  CopyButton,
  Panel,
  PanelHead,
  SectionMessage,
  SkeletonRows,
} from "@/client/components/optic";
import { downloadFile } from "@/client/lib/download";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { generateContentArticle } from "@/serverFunctions/content";
import type { ContentBriefResult } from "@/server/features/content/briefs";
import type { CoverageReport } from "@/server/features/content/coverage";
import {
  articleFilename,
  briefForArticle,
  coverageRows,
  coverageTone,
} from "./briefView";

/**
 * The article half of the screen: generate a draft from the brief, then show
 * its coverage report and the rendered markdown, with copy and download.
 */
export function ArticlePanel({
  projectId,
  brief,
}: {
  projectId: string;
  brief: ContentBriefResult;
}) {
  const mutation = useMutation({
    mutationFn: () =>
      generateContentArticle({
        data: { projectId, brief: briefForArticle(brief) },
      }),
  });
  const article = mutation.data;
  const ok = article?.status === "ok" ? article : null;

  return (
    <Panel labelledBy="content-article-title">
      <PanelHead
        id="content-article-title"
        title="Article"
        actions={
          ok && !mutation.isPending ? (
            <ArticleExport
              markdown={ok.articleMarkdown}
              filename={articleFilename(brief.skeleton.keyword)}
              onRegenerate={() => mutation.mutate()}
            />
          ) : undefined
        }
      />
      {mutation.isPending ? (
        <SkeletonRows label="Writing the article" rows={5} />
      ) : mutation.isError ? (
        <ArticleFailure
          message={getStandardErrorMessage(
            mutation.error,
            "Something went wrong. Try again in a moment.",
          )}
          onRetry={() => mutation.mutate()}
        />
      ) : article?.status === "unavailable" ? (
        <ArticleFailure
          tone="warn"
          message={article.message}
          onRetry={() => mutation.mutate()}
        />
      ) : ok ? (
        <div className="o-cb-article">
          <CoverageReportView report={ok.coverageReport} />
          <section className="o-cb-doc" aria-label="Generated article">
            <h3 className="o-cb-label">Article markdown</h3>
            <div className="o-cb-md">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={MARKDOWN_COMPONENTS}
              >
                {ok.articleMarkdown}
              </ReactMarkdown>
            </div>
          </section>
        </div>
      ) : (
        <SectionMessage
          icon={NotePencilIcon}
          divider
          title="Draft the article from this brief"
          actions={
            <button
              type="button"
              className="o-btn o-btn-primary o-sm"
              onClick={() => mutation.mutate()}
            >
              <SparkleIcon aria-hidden />
              Generate article
            </button>
          }
        >
          The article follows this brief’s H1, H2s, entities and target length;
          the coverage report scores how much of the brief it covers.
        </SectionMessage>
      )}
    </Panel>
  );
}

function ArticleExport({
  markdown,
  filename,
  onRegenerate,
}: {
  markdown: string;
  filename: string;
  onRegenerate: () => void;
}) {
  return (
    <>
      <CopyButton
        value={markdown}
        label="Copy Markdown"
        successMessage="Article markdown copied"
      />
      <button
        type="button"
        className="o-btn o-btn-secondary o-sm"
        onClick={() => downloadFile(markdown, filename, "text/markdown")}
      >
        <DownloadSimpleIcon aria-hidden />
        <span className="o-t">Download .md</span>
      </button>
      <button
        type="button"
        className="o-btn o-btn-quiet o-sm"
        onClick={onRegenerate}
      >
        <ArrowClockwiseIcon aria-hidden />
        <span className="o-t">Regenerate</span>
      </button>
    </>
  );
}

function ArticleFailure({
  tone = "bad",
  message,
  onRetry,
}: {
  tone?: "bad" | "warn";
  message: string;
  onRetry: () => void;
}) {
  return (
    <SectionMessage
      icon={tone === "bad" ? WarningIcon : InfoIcon}
      tone={tone}
      divider
      title={
        tone === "bad"
          ? "Couldn’t generate the article"
          : "Article generation is unavailable"
      }
      actions={
        <button
          type="button"
          className="o-btn o-btn-secondary o-sm"
          onClick={onRetry}
        >
          <ArrowClockwiseIcon aria-hidden />
          Try again
        </button>
      }
    >
      {message}
    </SectionMessage>
  );
}

function CoverageReportView({ report }: { report: CoverageReport }) {
  return (
    <section className="o-cb-coverage" aria-label="Coverage report">
      <header className="o-cb-cov-head">
        <div>
          <h3 className="o-cb-label">Coverage report</h3>
          <p className="o-cb-cov-summary">{report.summary}</p>
        </div>
        <p
          className="o-cb-overall"
          data-tone={coverageTone(report.overallScore)}
        >
          <b className="o-tnum">{report.overallScore}</b>
          <span>/ 100 overall</span>
        </p>
      </header>
      <ul className="o-cb-cov-rows">
        {coverageRows(report).map((row) => (
          <li key={row.key} className="o-cb-cov-row">
            <div className="o-cb-cov-top">
              <span className="o-cb-cov-name">{row.label}</span>
              <span className="o-cb-cov-detail">{row.detail}</span>
              <span
                className="o-cb-score o-tnum"
                data-tone={coverageTone(row.score)}
              >
                {row.score}
              </span>
            </div>
            {row.matched.length + row.missing.length > 0 ? (
              <ul className="o-cb-items">
                {row.matched.map((item) => (
                  <li key={`matched-${item}`} data-state="matched">
                    <CheckIcon aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
                {row.missing.map((item) => (
                  <li key={`missing-${item}`} data-state="missing">
                    <XIcon aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
