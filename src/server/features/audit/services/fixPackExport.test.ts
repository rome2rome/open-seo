import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { handleFixPackDownload } from "./fixPackExport";
import { AuditResultsService } from "./AuditResultsService";

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
const { testDb, db } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  const { drizzle } = await import("drizzle-orm/libsql");
  const schema = await import("@/db/schema");
  const sqlite = await createAiVisibilityTestDb();
  return {
    testDb: sqlite,
    db: drizzle(sqlite.client, { schema }),
  };
});
vi.mock("@/db", () => ({ db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));
vi.mock("@/server/lib/runtime-env", () => ({
  usesBetterAuthServer: async () => true,
}));
vi.mock("@/middleware/ensure-user/resolve", () => ({
  resolveUserContextFromHeaders: async () => ({
    organizationId: "organization",
    userId: "pat",
    role: "owner",
  }),
}));

const BASE_URL = "https://app.example.com";
const PRICING = "https://www.example.com/pricing";
const OLD = "https://www.example.com/old";

beforeEach(async () => {
  await testDb.seedProject();
  await testDb.client.executeMultiple(`
    INSERT INTO projects (id, organization_id, name, domain)
      VALUES ('other-project', 'organization', 'Other', 'other.test');
    INSERT INTO audits (id, project_id, started_by_user_id, start_url, status, config) VALUES
      ('audit', 'project', 'user', 'https://www.example.com/', 'completed', '{"maxPages":100,"lighthouseStrategy":"none"}'),
      ('other-audit', 'other-project', 'user', 'https://other.test/', 'completed', '{"maxPages":100,"lighthouseStrategy":"none"}');
    INSERT INTO audit_pages (id, audit_id, url, status_code, title, meta_description, h1_count, word_count, response_time_ms, fetch_class) VALUES
      ('p1', 'audit', 'https://www.example.com/pricing', 200, 'Pricing', '', 1, 500, 200, 'ok'),
      ('p2', 'audit', 'https://www.example.com/old', 500, NULL, NULL, 0, 120, 400, 'ok');
    INSERT INTO audit_issues (id, audit_id, page_id, page_url, issue_type, severity, details_json) VALUES
      ('i1', 'audit', 'p1', 'https://www.example.com/pricing', 'missing-title', 'critical', '{"length":0,"max":60}'),
      ('i2', 'audit', 'p2', 'https://www.example.com/old', 'server-error', 'critical', '{"statusCode":500}'),
      ('i3', 'audit', 'p1', 'https://www.example.com/pricing', 'missing-meta-description', 'warning', NULL),
      ('i4', 'audit', 'p1', 'https://www.example.com/pricing', 'not-a-real-issue', 'info', NULL);
  `);
});

const download = (query: string) =>
  handleFixPackDownload(
    new Request(`${BASE_URL}/api/audit/fix-pack/download?${query}`),
  );

describe("exportFixPack", () => {
  it("returns a signed download link for the audit's fix pack", async () => {
    const result = await AuditResultsService.exportFixPack(
      { projectId: "project", auditId: "audit", format: "markdown" },
      BASE_URL,
    );

    const url = new URL(result.url);
    expect(url.origin).toBe(BASE_URL);
    expect(url.pathname).toBe("/api/audit/fix-pack/download");
    expect(url.searchParams.get("projectId")).toBe("project");
    expect(url.searchParams.get("auditId")).toBe("audit");
    expect(url.searchParams.get("format")).toBe("markdown");
    expect(result).toMatchObject({
      format: "markdown",
      filename: "fix-pack-audit.md",
    });
  });

  it("refuses an audit that belongs to another project", async () => {
    await expect(
      AuditResultsService.exportFixPack(
        { projectId: "project", auditId: "other-audit", format: "json" },
        BASE_URL,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("handleFixPackDownload", () => {
  it("returns the markdown fix pack, top fixes first", async () => {
    const response = await download(
      "projectId=project&auditId=audit&format=markdown",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/markdown");
    expect(response.headers.get("Content-Disposition")).toContain(
      "fix-pack-audit.md",
    );
    const body = await response.text();
    expect(body).toContain("Top fixes first");
    expect(body).toContain("Pricing | example.com");
    expect(body).toContain(OLD);
    expect(body).not.toContain("not-a-real-issue");
    expect(body.indexOf("Missing title tag")).toBeLessThan(
      body.indexOf("Server error (5xx)"),
    );
  });

  it("returns the JSON fix pack when asked", async () => {
    const response = await download(
      "projectId=project&auditId=audit&format=json",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    const packSchema = z.object({
      runId: z.string(),
      generatedAt: z.string(),
      fixes: z.array(
        z.object({
          pageUrl: z.string(),
          issueType: z.string(),
          priority: z.number(),
          instruction: z.string(),
          suggestedValue: z.string(),
        }),
      ),
    });
    const pack = packSchema.parse(JSON.parse(await response.text()));
    expect(pack.runId).toBe("audit");
    expect(pack.fixes.map((fix) => [fix.issueType, fix.pageUrl])).toEqual([
      ["missing-title", PRICING],
      ["server-error", OLD],
      ["missing-meta-description", PRICING],
    ]);
    expect(pack.fixes[0]).toMatchObject({
      priority: 1,
      suggestedValue: "Pricing | example.com",
    });
    expect(pack.fixes[1]?.suggestedValue).toBe("https://www.example.com/");
  });

  it("does not serve another project's audit or an unknown project", async () => {
    expect(
      (await download("projectId=project&auditId=other-audit")).status,
    ).toBe(404);
    expect((await download("projectId=missing&auditId=audit")).status).toBe(
      404,
    );
  });
});
