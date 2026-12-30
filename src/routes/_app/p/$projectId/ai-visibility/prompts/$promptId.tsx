import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { cssVars, Panel, PanelHead } from "@/client/components/optic";
import { PromptHistoryPage } from "@/client/features/ai-visibility/PromptHistoryPage";
import {
  AiQueryError,
  aiPromptHistoryQueryOptions,
  aiVisibilityKey,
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

function usePromptRunSources(
  projectId: string,
  promptId: string,
  runId: string | undefined,
) {
  return useQuery({
    queryKey: [
      ...aiVisibilityKey(projectId),
      "winback",
      "sources",
      runId,
      promptId,
    ],
    queryFn: async () => {
      const rows: AiSourceRow[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 10; page++) {
        const result = await getAiVisibilitySources({
          data: {
            projectId,
            runId,
            promptId,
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

export const Route = createFileRoute(
  "/_app/p/$projectId/ai-visibility/prompts/$promptId",
)({
  loader: ({ params }) => {
    void queryClient.prefetchQuery(
      aiPromptHistoryQueryOptions(params.projectId, params.promptId),
    );
  },
  component: AiPromptHistoryRoute,
});

function AiPromptHistoryRoute() {
  const { projectId, promptId } = Route.useParams();
  return (
    <>
      <PromptHistoryPage
        key={`${projectId}:${promptId}`}
        projectId={projectId}
        promptId={promptId}
      />
      <PromptWinbackInsights projectId={projectId} promptId={promptId} />
    </>
  );
}

/**
 * This prompt's engine matrix and the citations it lost since the previous
 * run, so a prompt page shows which engines dropped which cited sites.
 */
function PromptWinbackInsights({
  projectId,
  promptId,
}: {
  projectId: string;
  promptId: string;
}) {
  const history = useQuery(aiPromptHistoryQueryOptions(projectId, promptId));
  const data = history.data;
  const finishedRuns =
    data?.historyRuns.filter((run) =>
      data.rows.some(
        (row) => row.runId === run.id && row.answerStatus === "answered",
      ),
    ) ?? [];
  const latestRun = finishedRuns[0];
  const previousRun = finishedRuns[1];
  const latestRows =
    data?.rows.filter((row) => row.runId === latestRun?.id) ?? [];
  const previousRows =
    data?.rows.filter((row) => row.runId === previousRun?.id) ?? [];
  const latestSources = usePromptRunSources(projectId, promptId, latestRun?.id);
  const previousSources = usePromptRunSources(
    projectId,
    promptId,
    previousRun?.id,
  );

  const latest =
    latestRun && latestSources.data
      ? buildWinbackRun(
          latestRun.id,
          latestRun.createdAt,
          latestRows,
          latestSources.data,
        )
      : null;
  const previous =
    previousRun && previousSources.data
      ? buildWinbackRun(
          previousRun.id,
          previousRun.createdAt,
          previousRows,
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
    history.isPending || (Boolean(latestRun) && latestSources.isPending);
  const error = history.error ?? latestSources.error ?? previousSources.error;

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
              void history.refetch();
              void latestSources.refetch();
              void previousSources.refetch();
            }}
          />
        </Panel>
      ) : null}
      <Panel labelledBy="av-prompt-engine-matrix-title">
        <PanelHead
          id="av-prompt-engine-matrix-title"
          title="Engine matrix"
          count={latestMatrix?.engines.length ?? 0}
        />
        {loading ? (
          <p className="o-msg o-compact">Loading engine matrix…</p>
        ) : !latestRun ? (
          <p className="o-msg o-compact">
            This prompt has no completed answers yet.
          </p>
        ) : (
          <div
            className="o-tbl"
            role="table"
            aria-label="Engine matrix for this prompt"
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
      <Panel labelledBy="av-prompt-winback-title">
        <PanelHead
          id="av-prompt-winback-title"
          title="Citations to win back"
          count={winback?.overall.length ?? 0}
        />
        {loading ? (
          <p className="o-msg o-compact">Loading citation changes…</p>
        ) : !latestRun || !previousRun ? (
          <p className="o-msg o-compact">
            Two finished runs are needed to show citations this prompt lost
            since the previous run.
          </p>
        ) : !latest || !previous ? (
          <p className="o-msg o-compact">Loading citation changes…</p>
        ) : winback && winback.overall.length ? (
          <>
            <div
              className="o-tbl"
              role="table"
              aria-label="Citations to win back for this prompt"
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
                aria-label="Citations this prompt lost by engine"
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
