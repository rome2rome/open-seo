import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { cssVars, Panel, PanelHead } from "@/client/components/optic";
import { PromptTrackingPage } from "@/client/features/ai-visibility/PromptTrackingPage";
import { PROMPT_TRACKING_TABS } from "@/client/features/ai-visibility/PromptTrackingTabs";
import {
  AiQueryError,
  aiRunResultsQueryOptions,
  aiTrackerQueryOptions,
  aiTrendQueryOptions,
  aiVisibilityKey,
  DEFAULT_AI_TREND_DAYS,
} from "@/client/features/ai-visibility/shared";
import { queryClient } from "@/client/tanstack-db/queryClient";
import { getAiVisibilitySources } from "@/serverFunctions/ai-visibility";
import {
  AI_VISIBILITY_ENGINE_MATRIX,
  citationWinback,
  engineLabel,
  summarizeEngineMatrix,
  type WinbackRun,
} from "@/server/features/ai-visibility/services/aiVisibilityWinback";
import type { AiObservationRow, AiSourceRow } from "@/shared/ai-visibility";

const tabs = PROMPT_TRACKING_TABS.map((item) => item.value);

const PROVIDER_LABELS: Record<string, string> = {
  litescrape: "LiteScrape",
  scrappa: "Scrappa",
  dataforseo: "DataForSEO",
  cloro: "Cloro",
};

function providerText(provider: string | null | undefined) {
  return provider ? (PROVIDER_LABELS[provider] ?? provider) : "–";
}

function buildWinbackRun(
  runId: string,
  createdAt: string | null | undefined,
  rows: readonly AiObservationRow[],
  sources: readonly AiSourceRow[],
): WinbackRun {
  const engines: {
    engine: string;
    mentioned: boolean;
    citedDomains: string[];
  }[] = [];
  const firstByEngine = new Map<string, (typeof engines)[number]>();
  for (const row of rows) {
    if (row.answerStatus !== "answered") continue;
    const entry = {
      engine: row.engine,
      mentioned: row.brands.some((brand) => brand.own && brand.mentioned),
      citedDomains: [] as string[],
    };
    engines.push(entry);
    if (!firstByEngine.has(row.engine)) firstByEngine.set(row.engine, entry);
  }
  for (const source of sources) {
    for (const { engine } of source.engines) {
      let entry = firstByEngine.get(engine);
      if (!entry) {
        entry = { engine, mentioned: false, citedDomains: [] };
        firstByEngine.set(engine, entry);
        engines.push(entry);
      }
      if (!entry.citedDomains.includes(source.domain))
        entry.citedDomains.push(source.domain);
    }
  }
  return { runId, createdAt: createdAt ?? null, engines };
}

function useRunSources(projectId: string, runId: string | undefined) {
  return useQuery({
    queryKey: [
      ...aiVisibilityKey(projectId),
      "winback",
      "sources",
      runId,
      "all",
    ],
    queryFn: async () => {
      const rows: AiSourceRow[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 10; page++) {
        const result = await getAiVisibilitySources({
          data: {
            projectId,
            runId,
            groupBy: "domain",
            branded: "all",
            ownership: "all",
            cursor,
            limit: 50,
          },
        });
        rows.push(...result.rows);
        if (!result.nextCursor) break;
        cursor = result.nextCursor;
      }
      return rows;
    },
    enabled: Boolean(runId),
  });
}

export const Route = createFileRoute("/_app/p/$projectId/ai-visibility/")({
  validateSearch: z.object({
    tab: z.enum(tabs).optional().catch(undefined),
  }),
  loader: ({ params: { projectId } }) => {
    void queryClient.prefetchQuery(
      aiTrendQueryOptions(projectId, DEFAULT_AI_TREND_DAYS),
    );
    // The prompt table reads the latest run's answers, known from a fresh
    // tracker: a cached one can predate the latest run.
    void queryClient
      .fetchQuery({ ...aiTrackerQueryOptions(projectId), staleTime: 0 })
      .then((state) => {
        const runId = state.recentRuns[0]?.id;
        if (runId)
          return queryClient.prefetchQuery(
            aiRunResultsQueryOptions(projectId, runId),
          );
      })
      .catch(() => undefined);
  },
  component: PromptTrackingRoute,
});

function PromptTrackingRoute() {
  const { projectId } = Route.useParams();
  const { tab } = Route.useSearch();
  return (
    <>
      <PromptTrackingPage
        key={projectId}
        projectId={projectId}
        tab={tab ?? "prompts"}
      />
      <AiVisibilityInsights projectId={projectId} />
    </>
  );
}

/**
 * Engine × run matrix and the citations lost since the previous run. Lives on
 * the tracking route so the engine/provider picture and win-back list sit
 * beside the existing prompt, competitor and citation views.
 */
function AiVisibilityInsights({ projectId }: { projectId: string }) {
  const tracker = useQuery(aiTrackerQueryOptions(projectId));
  const finished = (tracker.data?.recentRuns ?? []).filter(
    (run) => run.status === "completed" || run.status === "partial",
  );
  const latestRun = finished[0];
  const previousRun = finished[1];
  const latestResults = useQuery(
    aiRunResultsQueryOptions(projectId, latestRun?.id),
  );
  const previousResults = useQuery(
    aiRunResultsQueryOptions(projectId, previousRun?.id),
  );
  const latestSources = useRunSources(projectId, latestRun?.id);
  const previousSources = useRunSources(projectId, previousRun?.id);

  const latest =
    latestRun && latestResults.data && latestSources.data
      ? buildWinbackRun(
          latestRun.id,
          latestRun.createdAt,
          latestResults.data,
          latestSources.data,
        )
      : null;
  const previous =
    previousRun && previousResults.data && previousSources.data
      ? buildWinbackRun(
          previousRun.id,
          previousRun.createdAt,
          previousResults.data,
          previousSources.data,
        )
      : null;
  const latestMatrix = latest ? summarizeEngineMatrix(latest) : null;
  const previousMatrix = previous ? summarizeEngineMatrix(previous) : null;
  const latestByEngine = new Map(
    latestMatrix?.engines.map((row) => [row.engine, row]) ?? [],
  );
  const previousByEngine = new Map(
    previousMatrix?.engines.map((row) => [row.engine, row]) ?? [],
  );
  const winback = previous && latest ? citationWinback(previous, latest) : null;
  const loading =
    tracker.isPending ||
    (Boolean(latestRun) &&
      (latestResults.isPending || latestSources.isPending));
  const error =
    tracker.error ??
    latestResults.error ??
    latestSources.error ??
    previousResults.error ??
    previousSources.error;

  return (
    <div
      style={{
        flex: "0 0 auto",
        maxHeight: "46vh",
        overflowY: "auto",
        display: "grid",
        gap: "var(--o-gap)",
      }}
    >
      {error ? (
        <Panel>
          <AiQueryError
            error={error}
            retry={() => {
              void tracker.refetch();
              void latestResults.refetch();
              void latestSources.refetch();
              void previousResults.refetch();
              void previousSources.refetch();
            }}
          />
        </Panel>
      ) : null}
      <Panel labelledBy="av-engine-matrix-title">
        <PanelHead
          id="av-engine-matrix-title"
          title="Engine matrix"
          count={latestMatrix?.engines.length ?? 0}
        />
        {loading ? (
          <p className="o-msg o-compact">Loading engine matrix…</p>
        ) : !latestRun ? (
          <p className="o-msg o-compact">
            Run your prompts to compare the six AI engines and the providers
            that serve them.
          </p>
        ) : (
          <div
            className="o-tbl"
            role="table"
            aria-label="Engine matrix"
            style={cssVars({
              "--cols": "minmax(140px, 1fr) 160px 70px 90px 70px 70px",
            })}
          >
            <div className="o-thead" role="row">
              <span role="columnheader">
                <span className="o-th o-static">Engine</span>
              </span>
              <span role="columnheader">
                <span className="o-th o-static">Provider</span>
              </span>
              <span role="columnheader">
                <span className="o-th o-static o-num">Answers</span>
              </span>
              <span role="columnheader">
                <span className="o-th o-static">Mentioned</span>
              </span>
              <span role="columnheader">
                <span className="o-th o-static o-num">Score</span>
              </span>
              <span role="columnheader">
                <span className="o-th o-static o-num">Previous</span>
              </span>
            </div>
            <div className="o-tbody" role="rowgroup">
              {AI_VISIBILITY_ENGINE_MATRIX.map((row) => {
                const now = latestByEngine.get(row.engine);
                const before = previousByEngine.get(row.engine);
                return (
                  <div key={row.engine} className="o-row" role="row">
                    <span className="o-cell" role="cell">
                      {row.label}
                    </span>
                    <span className="o-cell" role="cell">
                      {row.providers.map(providerText).join(" / ")}
                    </span>
                    <span className="o-cell o-num" role="cell">
                      {now?.answers ?? 0}
                    </span>
                    <span className="o-cell" role="cell">
                      {now ? (now.mentioned ? "Yes" : "No") : "–"}
                    </span>
                    <span className="o-cell o-num" role="cell">
                      {now ? `${now.score}%` : "–"}
                    </span>
                    <span className="o-cell o-num" role="cell">
                      {before ? `${before.score}%` : "–"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <p className="o-msg o-compact">
          LiteScrape serves ChatGPT, Gemini, Google AI Overviews and Google AI
          Mode by default; Scrappa serves all six engines when
          AI_VISIBILITY_PROVIDER=scrappa, including Naver and Brave.
        </p>
      </Panel>
      <Panel labelledBy="av-winback-title">
        <PanelHead
          id="av-winback-title"
          title="Citations to win back"
          count={winback?.overall.length ?? 0}
        />
        {loading ? (
          <p className="o-msg o-compact">Loading citation changes…</p>
        ) : !latestRun || !previousRun ? (
          <p className="o-msg o-compact">
            Two finished runs are needed to show citations lost since the
            previous run.
          </p>
        ) : !latest || !previous ? (
          <p className="o-msg o-compact">Loading citation changes…</p>
        ) : winback && winback.overall.length ? (
          <>
            <div
              className="o-tbl"
              role="table"
              aria-label="Citations to win back"
              style={cssVars({
                "--cols": "minmax(180px, 1fr) 180px 140px",
              })}
            >
              <div className="o-thead" role="row">
                <span role="columnheader">
                  <span className="o-th o-static">Cited site</span>
                </span>
                <span role="columnheader">
                  <span className="o-th o-static">Lost by engine</span>
                </span>
                <span role="columnheader">
                  <span className="o-th o-static">Provider</span>
                </span>
              </div>
              <div className="o-tbody" role="rowgroup">
                {winback.overall.map((lost) => (
                  <div key={lost.domain} className="o-row" role="row">
                    <span className="o-cell" role="cell" title={lost.domain}>
                      {lost.domain}
                    </span>
                    <span className="o-cell" role="cell">
                      {lost.engines
                        .map((entry) => engineLabel(entry.engine))
                        .join(", ")}
                    </span>
                    <span className="o-cell" role="cell">
                      {lost.engines
                        .map((entry) => providerText(entry.provider))
                        .join(", ")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {winback.byEngine.length ? (
              <div
                className="o-tbl"
                role="table"
                aria-label="Citations lost by engine"
                style={cssVars({
                  "--cols": "140px 140px minmax(200px, 1fr)",
                })}
              >
                <div className="o-thead" role="row">
                  <span role="columnheader">
                    <span className="o-th o-static">Engine</span>
                  </span>
                  <span role="columnheader">
                    <span className="o-th o-static">Provider</span>
                  </span>
                  <span role="columnheader">
                    <span className="o-th o-static">Domains lost</span>
                  </span>
                </div>
                <div className="o-tbody" role="rowgroup">
                  {winback.byEngine.map((loss) => (
                    <div key={loss.engine} className="o-row" role="row">
                      <span className="o-cell" role="cell">
                        {engineLabel(loss.engine)}
                      </span>
                      <span className="o-cell" role="cell">
                        {providerText(loss.provider)}
                      </span>
                      <span
                        className="o-cell"
                        role="cell"
                        title={loss.domains.join(", ")}
                      >
                        {loss.domains.join(", ")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <p className="o-msg o-compact">
            No citations were lost since the previous run.
          </p>
        )}
      </Panel>
    </div>
  );
}
