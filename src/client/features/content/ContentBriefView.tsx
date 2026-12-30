import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import {
  ArrowClockwiseIcon,
  InfoIcon,
  NotePencilIcon,
  SparkleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import {
  Notice,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  SkeletonRows,
  Spinner,
  fmtInt,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { generateContentBrief } from "@/serverFunctions/content";
import type { ContentBriefResult } from "@/server/features/content/briefs";
import { buildBriefView, type BriefView } from "./briefView";
import { ArticlePanel } from "./ContentArticlePanel";

const CONTENT_BRIEF_STALE_TIME_MS = 10 * 60 * 1000;

function useContentBrief(projectId: string, keyword: string, locale: string) {
  return useQuery({
    queryKey: ["content-brief", projectId, keyword, locale],
    queryFn: () =>
      generateContentBrief({
        data: { projectId, keyword, locale: locale || null },
      }),
    enabled: keyword.length > 0,
    staleTime: CONTENT_BRIEF_STALE_TIME_MS,
    retry: false,
  });
}

type ContentBriefQuery = ReturnType<typeof useContentBrief>;

/**
 * Content Brief: a keyword becomes a brief (H1, ranked H2 candidates,
 * entities, target length), and the brief becomes an article scored against
 * its own coverage requirements. The keyword and locale live in the URL so a
 * brief can be reloaded or shared.
 */
export function ContentBriefView({
  projectId,
  keyword,
  locale,
  onSearch,
}: {
  projectId: string;
  keyword: string;
  locale: string;
  onSearch: (keyword: string, locale: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [keywordDraft, setKeywordDraft] = useState(keyword);
  const [localeDraft, setLocaleDraft] = useState(locale);
  const trimmedKeyword = keyword.trim();

  const briefQuery = useContentBrief(projectId, trimmedKeyword, locale);
  const brief = briefQuery.data;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextKeyword = keywordDraft.trim().replace(/\s+/g, " ");
    const nextLocale = localeDraft.trim();
    if (!nextKeyword) {
      inputRef.current?.focus();
      return;
    }
    if (nextKeyword === trimmedKeyword && nextLocale === locale) {
      void briefQuery.refetch();
      return;
    }
    onSearch(nextKeyword, nextLocale);
  };

  return (
    <div className="o-area-content">
      <PageFrame
        head={
          <PageHead
            title="Content Brief"
            description="Turn a keyword into an H1, ranked outline, entities and a target length from the top search results, then draft the article and check how much of the brief it covers."
          />
        }
        band={
          <form
            className="o-cb-form o-panel o-thick o-cast"
            aria-label="Build a content brief"
            onSubmit={submit}
          >
            <label className="o-cb-field">
              <span className="o-cb-field-label">Keyword</span>
              <input
                ref={inputRef}
                className="o-input"
                type="text"
                name="keyword"
                required
                maxLength={300}
                autoComplete="off"
                spellCheck={false}
                placeholder="Keyword to write about, like kids clothing online"
                value={keywordDraft}
                onChange={(event) => setKeywordDraft(event.target.value)}
              />
            </label>
            <label className="o-cb-field o-cb-field-locale">
              <span className="o-cb-field-label">Locale (optional)</span>
              <input
                className="o-input"
                type="text"
                name="locale"
                minLength={2}
                maxLength={64}
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. en-US"
                aria-describedby="content-brief-locale-note"
                value={localeDraft}
                onChange={(event) => setLocaleDraft(event.target.value)}
              />
            </label>
            <div className="o-cb-form-actions">
              <button
                type="submit"
                className={
                  brief ? "o-btn o-btn-secondary" : "o-btn o-btn-primary"
                }
                disabled={briefQuery.isFetching}
              >
                {briefQuery.isFetching ? (
                  <Spinner size="xs" />
                ) : (
                  <SparkleIcon aria-hidden />
                )}
                {briefQuery.isFetching
                  ? "Building brief"
                  : brief
                    ? "Rebuild brief"
                    : "Build brief"}
              </button>
            </div>
            <p className="o-hint o-cb-form-hint" id="content-brief-locale-note">
              Leave the locale empty to use the project’s market.
            </p>
          </form>
        }
      >
        <BriefContent
          projectId={projectId}
          keyword={trimmedKeyword}
          briefQuery={briefQuery}
          brief={brief}
          inputRef={inputRef}
        />
      </PageFrame>
    </div>
  );
}

function BriefContent({
  projectId,
  keyword,
  briefQuery,
  brief,
  inputRef,
}: {
  projectId: string;
  keyword: string;
  briefQuery: ContentBriefQuery;
  brief: ContentBriefResult | undefined;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  if (!keyword) {
    return (
      <Panel>
        <SectionMessage
          icon={NotePencilIcon}
          size="page"
          title="Build a content brief from the search results"
          actions={
            <button
              type="button"
              className="o-btn o-btn-primary"
              onClick={() => inputRef.current?.focus()}
            >
              Enter a keyword
            </button>
          }
        >
          Enter a keyword above to see its H1, ranked H2 candidates, entities
          and target length, then draft the article and check how much of the
          brief it covers.
        </SectionMessage>
      </Panel>
    );
  }
  if (briefQuery.isPending) {
    return <SkeletonRows label="Building the content brief" rows={6} />;
  }
  if (briefQuery.isError) {
    return (
      <Panel>
        <SectionMessage
          icon={WarningIcon}
          tone="bad"
          title="Couldn’t build the content brief"
          actions={
            <button
              type="button"
              className="o-btn o-btn-secondary o-sm"
              onClick={() => void briefQuery.refetch()}
            >
              <ArrowClockwiseIcon aria-hidden />
              Try again
            </button>
          }
        >
          {getStandardErrorMessage(
            briefQuery.error,
            "Something went wrong. Try again in a moment.",
          )}
        </SectionMessage>
      </Panel>
    );
  }
  if (!brief) return null;
  const view = buildBriefView(brief);
  return (
    <>
      {view.notice ? (
        <Notice
          tone={view.notice.tone}
          icon={view.notice.tone === "warn" ? WarningIcon : InfoIcon}
          title={view.notice.title}
        >
          {view.notice.message}
        </Notice>
      ) : null}
      <Panel labelledBy="content-brief-title">
        <PanelHead
          id="content-brief-title"
          title="Content brief"
          count={`${fmtInt(view.resultsAnalyzed)} ${
            view.resultsAnalyzed === 1 ? "result" : "results"
          } analyzed`}
        />
        <BriefBody view={view} />
      </Panel>
      <ArticlePanel
        key={`${brief.skeleton.keyword}:${brief.skeleton.locale ?? ""}`}
        projectId={projectId}
        brief={brief}
      />
    </>
  );
}

function BriefBody({ view }: { view: BriefView }) {
  return (
    <div className="o-cb-body">
      {view.warnings.length > 0 ? (
        <ul className="o-cb-warnings">
          {view.warnings.map((warning) => (
            <li key={warning}>
              <WarningIcon aria-hidden />
              <span>{warning}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <section className="o-cb-block">
        <h3 className="o-cb-label">H1 suggestion</h3>
        <p className="o-cb-h1">{view.h1}</p>
      </section>
      <section className="o-cb-block">
        <h3 className="o-cb-label">
          H2 candidates{" "}
          <span className="o-cb-count">{fmtInt(view.h2.length)}</span>
        </h3>
        {view.h2.length === 0 ? (
          <p className="o-cb-none">
            No heading candidates were found for this keyword.
          </p>
        ) : (
          <ol className="o-cb-ranked">
            {view.h2.map((candidate, index) => (
              <li key={`${candidate.text}-${index}`}>
                <span className="o-cb-rank o-tnum">{index + 1}</span>
                <span className="o-cb-candidate">{candidate.text}</span>
                {candidate.detail ? (
                  <span className="o-cb-detail">{candidate.detail}</span>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="o-cb-block">
        <h3 className="o-cb-label">
          Entities{" "}
          <span className="o-cb-count">{fmtInt(view.entities.length)}</span>
        </h3>
        {view.entities.length === 0 ? (
          <p className="o-cb-none">
            No entity candidates were found in the competing snippets.
          </p>
        ) : (
          <ul className="o-cb-chips">
            {view.entities.map((entity, index) => (
              <li key={`${entity.text}-${index}`}>
                <b>{entity.text}</b>
                {entity.detail ? <span>{entity.detail}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="o-cb-block">
        <h3 className="o-cb-label">Target length</h3>
        <p className="o-cb-target">
          <b className="o-tnum">{fmtInt(view.targetWordCount)}</b> words
          <span className="o-hint">{view.targetWordCountNote}</span>
        </p>
      </section>
    </div>
  );
}
