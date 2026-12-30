import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

/**
 * SearchAtlas-clone flows that need no LLM key:
 *
 * - Agent: with OPENROUTER_API_KEY unset the chat still accepts a question and
 *   answers with the readable "needs an OpenRouter connection" notice. The
 *   turn never crashes the screen or shows a raw error.
 * - OTTO Recommendations: the audit detail's recommendations tab ranks fixes
 *   most important first (severity × affected pages) and exports a fix pack
 *   through the signed download link.
 *
 * Audit results normally come from a live crawl, and the crawler blocks local
 * and private hosts. The fixture rows below stand in for a finished crawl and
 * are written straight to the local D1 database the dev server reads (the
 * same store `scripts/seed-projects.ts` writes to).
 */

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const D1_DIR = join(
  repoRoot,
  ".wrangler/state/v3/d1/miniflare-D1DatabaseObject",
);
const FIXTURE_HOST = "fixture.open-seo.test";
const FIXTURE_START_URL = `https://${FIXTURE_HOST}/`;

/**
 * The repo's setup modal opens whenever the search API key is unverified. It
 * arrives after the key-status query resolves, so poll for it briefly; a
 * deployment with a verified key never shows it.
 */
async function dismissSetupModal(page: Page) {
  const modal = page.getByRole("dialog", { name: "One quick setup step" });
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    if (await modal.isVisible().catch(() => false)) {
      await modal.getByRole("button", { name: "Dismiss" }).click();
      await modal.waitFor({ state: "hidden" }).catch(() => undefined);
      return;
    }
    await page.waitForTimeout(100);
  }
}

async function getProjectId(page: Page) {
  await page.goto("/");
  await page.waitForURL(/\/p\/[^/]+\/?$/, { timeout: 30_000 });
  const match = new URL(page.url()).pathname.match(/\/p\/([^/]+)/);
  if (!match) throw new Error(`Could not read project id from ${page.url()}`);
  await dismissSetupModal(page);
  return match[1];
}

function localDatabase(): string | null {
  if (!existsSync(D1_DIR)) return null;
  for (const name of readdirSync(D1_DIR)) {
    if (!name.endsWith(".sqlite")) continue;
    const path = join(D1_DIR, name);
    try {
      const db = new DatabaseSync(path, { readOnly: true });
      const migrated = db
        .prepare(
          "select 1 from sqlite_master where type = 'table' and name = 'audits'",
        )
        .get();
      db.close();
      if (migrated) return path;
    } catch {
      // Not a database file (or locked mid-creation): try the next one.
    }
  }
  return null;
}

/** The local D1, migrated first when the checkout has never run dev. */
function ensureLocalDatabase(): string {
  const existing = localDatabase();
  if (existing) return existing;
  execFileSync("pnpm", ["db:migrate:local"], {
    cwd: repoRoot,
    stdio: "pipe",
  });
  const migrated = localDatabase();
  if (!migrated)
    throw new Error("Local D1 has no audits table after pnpm db:migrate:local");
  return migrated;
}

interface FixturePage {
  url: string;
  title: string | null;
  metaDescription: string | null;
  wordCount: number;
  imagesTotal: number;
  imagesMissingAlt: number;
  issues: { issueType: string; severity: "critical" | "warning" }[];
}

// Ranking: missing-title critical × 2 pages = 6, images-missing-alt warning ×
// 2 = 4, missing-meta-description warning × 1 = 2. Most important fix first.
const FIXTURE_PAGES: FixturePage[] = [
  {
    url: `https://${FIXTURE_HOST}/`,
    title: null,
    metaDescription: "The fixture home page.",
    wordCount: 820,
    imagesTotal: 4,
    imagesMissingAlt: 0,
    issues: [{ issueType: "missing-title", severity: "critical" }],
  },
  {
    url: `https://${FIXTURE_HOST}/pricing`,
    title: null,
    metaDescription: "Plans and pricing.",
    wordCount: 940,
    imagesTotal: 3,
    imagesMissingAlt: 2,
    issues: [
      { issueType: "missing-title", severity: "critical" },
      { issueType: "images-missing-alt", severity: "warning" },
    ],
  },
  {
    url: `https://${FIXTURE_HOST}/guide`,
    title: "Fixture guide",
    metaDescription: null,
    wordCount: 700,
    imagesTotal: 2,
    imagesMissingAlt: 1,
    issues: [
      { issueType: "images-missing-alt", severity: "warning" },
      { issueType: "missing-meta-description", severity: "warning" },
    ],
  },
];

/** Inserts one finished audit run with its pages and issues. */
function seedCompletedAudit(projectId: string): string {
  const db = new DatabaseSync(ensureLocalDatabase());
  db.exec("PRAGMA busy_timeout = 5000");
  const auditId = randomUUID();
  const now = new Date().toISOString();
  try {
    db.exec("BEGIN");
    // Drop an earlier run of this fixture so repeat runs stay deterministic.
    for (const table of ["audit_issues", "audit_pages"]) {
      db.prepare(
        `delete from ${table} where audit_id in (select id from audits where start_url = ?)`,
      ).run(FIXTURE_START_URL);
    }
    db.prepare("delete from audits where start_url = ?").run(FIXTURE_START_URL);
    db.prepare(
      `insert into audits (
        id, project_id, started_by_user_id, start_url, status, config,
        pages_crawled, pages_total, current_phase, started_at, completed_at,
        trigger
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      auditId,
      projectId,
      "local-admin",
      FIXTURE_START_URL,
      "completed",
      JSON.stringify({
        maxPages: 50,
        lighthouseStrategy: "none",
        renderJavaScript: false,
      }),
      FIXTURE_PAGES.length,
      FIXTURE_PAGES.length,
      "complete",
      now,
      now,
      "manual",
    );
    const insertPage = db.prepare(
      `insert into audit_pages (
        id, audit_id, url, status_code, title, meta_description, h1_count,
        word_count, images_total, images_missing_alt, fetch_class, crawl_depth,
        response_time_ms
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertIssue = db.prepare(
      `insert into audit_issues (
        id, audit_id, page_id, page_url, issue_type, severity, details_json
      ) values (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const page of FIXTURE_PAGES) {
      const pageId = randomUUID();
      insertPage.run(
        pageId,
        auditId,
        page.url,
        200,
        page.title,
        page.metaDescription,
        1,
        page.wordCount,
        page.imagesTotal,
        page.imagesMissingAlt,
        "ok",
        1,
        180,
      );
      for (const issue of page.issues) {
        insertIssue.run(
          randomUUID(),
          auditId,
          pageId,
          page.url,
          issue.issueType,
          issue.severity,
          null,
        );
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
  return auditId;
}

test.describe("Agent action plan", () => {
  test("a question while the LLM endpoint is unreachable ends in a readable notice", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const projectId = await getProjectId(page);
    await page.goto(`/agent?project=${projectId}`);
    await dismissSetupModal(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Agent" }),
    ).toBeVisible({ timeout: 30_000 });

    // First visit: pick a starter goal so the composer opens. A visit after
    // an earlier run already has a saved goal and opens on the transcript.
    const goal = page.getByRole("button", {
      name: /Grow traffic to my most important pages/,
    });
    const composer = page.getByRole("textbox", {
      name: "Ask about SEO or AI search visibility",
    });
    await expect(composer.or(goal)).toBeVisible({ timeout: 30_000 });
    if (await goal.isVisible()) await goal.click();
    await expect(composer).toBeVisible({ timeout: 30_000 });

    // Unique per run so an earlier run's transcript never satisfies the turn.
    const question = `Why is my site losing traffic? (${Date.now()})`;
    await composer.fill(question);
    const send = page.getByRole("button", { name: "Send message" });
    await expect(send).toBeEnabled({ timeout: 30_000 });
    await send.click();

    // The question lands in the transcript and the reply reports the failure
    // in plain words instead of a raw error. The e2e server points
    // OPENROUTER_BASE_URL at a dead local port (see playwright.config.ts), so
    // every LLM call fails fast and deterministically with this notice —
    // no live provider is ever reached from e2e.
    const turn = page.locator("article").filter({ hasText: question });
    await expect(turn).toBeVisible({ timeout: 30_000 });
    await expect(turn.getByRole("status")).toHaveText(
      "I couldn’t finish this reply. Try again in a moment.",
      { timeout: 30_000 },
    );

    // The screen stays usable for the next question.
    await expect(composer).toBeEnabled();
    expect(pageErrors).toEqual([]);
  });
});

test.describe("OTTO Recommendations", () => {
  test("the audit results tab ranks the fixes most important first", async ({
    page,
  }) => {
    const projectId = await getProjectId(page);
    // Quiet the dashboard's background queries before writing to D1 from this
    // process: workerd surfaces SQLITE_BUSY while another writer holds a lock.
    await page.waitForLoadState("networkidle");
    await page.goto("about:blank");
    const auditId = seedCompletedAudit(projectId);

    await page.goto(`/p/${projectId}/audit?auditId=${auditId}`);
    await dismissSetupModal(page);

    const recommendations = page.getByRole("radio", {
      name: "OTTO Recommendations",
    });
    await expect(recommendations).toBeVisible({ timeout: 30_000 });
    await recommendations.click();

    await expect
      .poll(() => new URL(page.url()).searchParams.get("tab"))
      .toBe("recommendations");
    await expect(
      page.getByRole("heading", { level: 2, name: "OTTO Recommendations" }),
    ).toBeVisible();

    const groups = page.locator(".o-rec-group");
    await expect(groups).toHaveCount(3, { timeout: 30_000 });
    await expect(groups.nth(0).getByRole("heading", { level: 3 })).toHaveText(
      "Missing title tag",
    );
    await expect(groups.nth(1).getByRole("heading", { level: 3 })).toHaveText(
      "Images missing alt text",
    );
    await expect(groups.nth(2).getByRole("heading", { level: 3 })).toHaveText(
      "Missing meta description",
    );

    // The top fix carries its priority badge and exact per-page suggestion.
    await expect(groups.nth(0).locator(".o-prio")).toHaveAttribute(
      "data-priority",
      "1",
    );
    await expect(groups.nth(0).locator(".o-rec-when")).toHaveText("Fix first");
    await expect(groups.nth(0).locator(".o-rec-fixes > li")).toHaveCount(2);
    await expect(
      groups.nth(0).locator(".o-rec-value, .o-rec-none").first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Export fix pack/ }),
    ).toBeEnabled();
  });

  test("Export fix pack downloads the ranked markdown and JSON", async ({
    page,
  }) => {
    const projectId = await getProjectId(page);
    await page.waitForLoadState("networkidle");
    await page.goto("about:blank");
    const auditId = seedCompletedAudit(projectId);

    await page.goto(
      `/p/${projectId}/audit?auditId=${auditId}&tab=recommendations`,
    );
    await dismissSetupModal(page);
    await expect(
      page.getByRole("heading", { level: 2, name: "OTTO Recommendations" }),
    ).toBeVisible({ timeout: 30_000 });

    const [markdown] = await Promise.all([
      page.waitForEvent("download"),
      (async () => {
        await page.getByRole("button", { name: /Export fix pack/ }).click();
        await page.getByRole("menuitem", { name: "Markdown (.md)" }).click();
      })(),
    ]);
    expect(markdown.suggestedFilename()).toBe(`fix-pack-${auditId}.md`);
    const markdownUrl = new URL(markdown.url());
    expect(markdownUrl.pathname).toBe("/api/audit/fix-pack/download");
    expect(markdownUrl.searchParams.get("projectId")).toBe(projectId);
    expect(markdownUrl.searchParams.get("auditId")).toBe(auditId);
    expect(markdownUrl.searchParams.get("format")).toBe("markdown");
    const markdownText = readFileSync(await markdown.path(), "utf8");
    expect(markdownText).toContain("## Top fixes first");
    expect(markdownText).toContain("1. Missing title tag (missing-title)");
    const titleAt = markdownText.indexOf("(missing-title)");
    const altAt = markdownText.indexOf("(images-missing-alt)");
    const metaAt = markdownText.indexOf("(missing-meta-description)");
    expect(titleAt).toBeGreaterThan(-1);
    expect(altAt).toBeGreaterThan(titleAt);
    expect(metaAt).toBeGreaterThan(altAt);

    const [json] = await Promise.all([
      page.waitForEvent("download"),
      (async () => {
        await page.getByRole("button", { name: /Export fix pack/ }).click();
        await page.getByRole("menuitem", { name: "JSON (.json)" }).click();
      })(),
    ]);
    expect(json.suggestedFilename()).toBe(`fix-pack-${auditId}.json`);
    expect(new URL(json.url()).searchParams.get("format")).toBe("json");
    const pack = JSON.parse(readFileSync(await json.path(), "utf8")) as {
      runId: string;
      fixes: { issueType: string; priority: number; pageUrl: string }[];
    };
    expect(pack.runId).toBe(auditId);
    expect(pack.fixes.map((fix) => fix.issueType)).toEqual([
      "missing-title",
      "missing-title",
      "images-missing-alt",
      "images-missing-alt",
      "missing-meta-description",
    ]);
    expect(pack.fixes[0]?.priority).toBe(1);
  });
});
