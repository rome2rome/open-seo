import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import type * as AiTrendModule from "@/server/features/ai-visibility/services/aiVisibilityTrend";
import type * as FixPacksModule from "@/server/features/audit/services/fixPacks";
import type * as GscServiceModule from "@/server/features/gsc/services/GscService";
import { buildWeeklyReport } from "./weeklyReportContent";
import { getWeeklyReportWeek } from "./weeklyReportWindow";

const { testDb, getWeeklyPerformance, loadAiTrendMock, buildFixPackMock } =
  await vi.hoisted(async () => {
    const { createAiVisibilityTestDb } =
      await import("@/server/features/ai-visibility/aiVisibilityTestDb");
    return {
      testDb: await createAiVisibilityTestDb(),
      getWeeklyPerformance:
        vi.fn<typeof GscServiceModule.GscService.getWeeklyPerformance>(),
      loadAiTrendMock: vi.fn<typeof AiTrendModule.loadAiTrend>(),
      buildFixPackMock: vi.fn<typeof FixPacksModule.buildFixPack>(),
    };
  });

vi.mock("cloudflare:workers", () => ({
  env: { DATABASE_PROVIDER: "d1", BETTER_AUTH_SECRET: "test-secret" },
}));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getWeeklyPerformance },
}));
vi.mock(
  "@/server/features/ai-visibility/services/aiVisibilityTrend",
  async (importOriginal) => ({
    ...(await importOriginal<typeof AiTrendModule>()),
    loadAiTrend: loadAiTrendMock,
  }),
);
vi.mock(
  "@/server/features/audit/services/fixPacks",
  async (importOriginal) => ({
    ...(await importOriginal<typeof FixPacksModule>()),
    buildFixPack: buildFixPackMock,
  }),
);

function row(key: string, clicks: number): GscSearchAnalyticsRow {
  return {
    keys: [key],
    clicks,
    impressions: clicks * 20,
    ctr: 0.05,
    position: 8,
  };
}

const NOW = new Date("2026-12-07T15:05:00Z");
const WEEK = getWeeklyReportWeek(NOW)!;

function gsc() {
  return {
    siteUrl: "sc-domain:example.com",
    platform: null,
    platformHandle: null,
    days: [row("2026-12-01", 10)],
    previousDays: [row("2026-11-24", 8)],
    queries: [],
    previousQueries: [],
    pages: [],
    previousPages: [],
  };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  const trend = await vi.importActual<typeof AiTrendModule>(
    "@/server/features/ai-visibility/services/aiVisibilityTrend",
  );
  loadAiTrendMock.mockImplementation(trend.loadAiTrend);
  const fixPacks = await vi.importActual<typeof FixPacksModule>(
    "@/server/features/audit/services/fixPacks",
  );
  buildFixPackMock.mockImplementation(fixPacks.buildFixPack);
  getWeeklyPerformance.mockResolvedValue(gsc());

  await testDb.client.executeMultiple(`
    DELETE FROM ai_sources;
    DELETE FROM ai_matches;
    DELETE FROM ai_observations;
    DELETE FROM ai_prompts;
    DELETE FROM ai_runs;
    DELETE FROM ai_trackers;
    DELETE FROM audit_issues;
    DELETE FROM audit_pages;
    DELETE FROM audits;
    DELETE FROM organization;
    INSERT INTO organization (id, name, slug, created_at)
      VALUES ('org', 'Org', 'org', 0);
    INSERT INTO projects (id, organization_id, name, domain) VALUES
      ('vis', 'org', 'Vis', 'vis.example'),
      ('audited', 'org', 'Audited', 'audited.example'),
      ('plain', 'org', 'Plain', 'plain.example');
    INSERT INTO ai_trackers (id, project_id, enabled, created_at)
      VALUES ('t-vis', 'vis', 1, '2026-10-01');
    INSERT INTO ai_prompts (id, tracker_id, topic, text, created_at)
      VALUES ('p-vis', 't-vis', 'General', 'best seo tool', '2026-10-01');
    INSERT INTO ai_runs (id, tracker_id, project_id, trigger, status, location_code, language_code, created_at, completed_at) VALUES
      ('run-previous', 't-vis', 'vis', 'scheduled', 'completed', 2840, 'en', '2026-11-27T12:00:00.000Z', '2026-11-27T12:10:00.000Z'),
      ('run-latest', 't-vis', 'vis', 'scheduled', 'completed', 2840, 'en', '2026-12-05T12:00:00.000Z', '2026-12-05T12:10:00.000Z');
    INSERT INTO ai_observations (id, run_id, prompt_id, engine, exclude_from_metrics, branded, status, collected_at, answer_markdown) VALUES
      ('obs-previous', 'run-previous', 'p-vis', 'chatgpt', 0, 0, 'completed', '2026-11-27T12:05:00.000Z', 'Old answer'),
      ('obs-latest', 'run-latest', 'p-vis', 'chatgpt', 0, 0, 'completed', '2026-12-05T12:05:00.000Z', 'New answer');
    INSERT INTO ai_matches (id, observation_id, name, domain, own, mentioned, cited) VALUES
      ('match-previous', 'obs-previous', 'Vis', 'vis.example', 1, 0, 0),
      ('match-latest', 'obs-latest', 'Vis', 'vis.example', 1, 1, 0);
    INSERT INTO ai_sources (id, observation_id, url, domain, title, position)
      VALUES ('source-previous', 'obs-previous', 'https://docs.example.org/guide', 'docs.example.org', 'Guide', 1);
    INSERT INTO audits (id, project_id, started_by_user_id, start_url, status, pages_crawled, completed_at) VALUES
      ('audit-1', 'audited', 'starter', 'https://audited.example/', 'completed', 2, '2026-12-03T10:10:00.000Z');
    INSERT INTO audit_pages (id, audit_id, url, title, meta_description, h1_count, word_count, status_code, response_time_ms) VALUES
      ('page-a', 'audit-1', 'https://audited.example/a', 'Alpha', 'Alpha description', 1, 400, 200, 350),
      ('page-b', 'audit-1', 'https://audited.example/b', NULL, NULL, 0, 150, 200, 350);
    INSERT INTO audit_issues (id, audit_id, page_url, issue_type, severity, details_json) VALUES
      ('issue-1', 'audit-1', 'https://audited.example/a', 'missing-title', 'critical', '{"length":0,"max":60}'),
      ('issue-2', 'audit-1', 'https://audited.example/b', 'missing-title', 'critical', '{"length":0,"max":60}'),
      ('issue-3', 'audit-1', 'https://audited.example/a', 'missing-meta-description', 'warning', NULL),
      ('issue-4', 'audit-1', 'https://audited.example/a', 'made-up-issue', 'info', NULL);
  `);
});

afterEach(() => {
  vi.useRealTimers();
});

function report(projectId: string) {
  return buildWeeklyReport({
    project: { id: projectId, name: projectId },
    week: WEEK,
    reportUrl: `https://app.example/p/${projectId}/search-performance?range=last_7_days`,
    now: NOW,
  });
}

describe("buildWeeklyReport sections", () => {
  it("adds the AI Visibility trend and win-back note when the project tracks prompts", async () => {
    const props = await report("vis");

    expect(props).toMatchObject({
      aiVisibilityMentions: "100.0%",
      aiVisibilityMentionsUp: "+100.0 pts",
      aiVisibilityMentionsDown: "",
      aiVisibilityCitations: "0.0%",
      aiVisibilityCitationsUp: "No change",
      aiVisibilityCitationsDown: "",
      aiVisibilityWinback: "1 citation lost: docs.example.org",
      aiEngine1Name: "ChatGPT",
      aiEngine1Gain: "100.0% (+100.0 pts)",
      aiEngine1Drop: "",
      aiEngine2Name: "",
    });
  });

  it("ranks the latest audit's top fixes by importance", async () => {
    const props = await report("audited");

    expect(props).toMatchObject({
      topFix1Title: "Missing title tag",
      topFix1Detail: "Priority 1 · critical · 2 pages",
      topFix1Action:
        "Add a unique <title> of 50–60 characters that states the page's primary topic.",
      topFix2Title: "Missing meta description",
      topFix2Detail: "Priority 2 · warning · 1 page",
      topFix3Title: "",
      topFix3Detail: "",
      topFix3Action: "",
    });
  });

  it("omits both sections when the project has no visibility data or audit", async () => {
    const props = await report("plain");

    expect(props).toMatchObject({
      clicks: "10",
      aiVisibilityMentions: "",
      aiVisibilityMentionsUp: "",
      aiVisibilityWinback: "",
      aiEngine1Name: "",
      aiEngine1Gain: "",
      topFix1Title: "",
      topFix1Detail: "",
      topFix1Action: "",
    });
  });

  it("omits a section whose data source fails and still builds the report", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    loadAiTrendMock.mockRejectedValue(new Error("visibility source down"));
    buildFixPackMock.mockImplementation(() => {
      throw new Error("audit source down");
    });

    const props = await report("audited");

    expect(props).toMatchObject({
      clicks: "10",
      siteAuditIssues: "2 critical · 1 warning",
      aiVisibilityMentions: "",
      aiEngine1Name: "",
      topFix1Title: "",
    });
  });
});
