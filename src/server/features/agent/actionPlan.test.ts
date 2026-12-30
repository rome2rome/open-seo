import { describe, expect, it } from "vitest";
import {
  buildActionPlan,
  parseActionPlan,
  parseTopFixesOutput,
  renderActionPlanBlock,
  type ActionPlanFixSource,
} from "@/shared/agentActionPlan";

const HOME = "https://shop.example/";
const SIZING = "https://shop.example/sizing";

const FIXES: ActionPlanFixSource[] = [
  {
    pageUrl: HOME,
    issueType: "missing-title",
    priority: 1,
    severity: "critical",
    instruction:
      "Add a unique <title> of 50–60 characters that states the page's primary topic.",
    suggestedValue: "Kids Clothing Online | Kids Shop",
  },
  {
    pageUrl: SIZING,
    issueType: "missing-meta-description",
    priority: 2,
    severity: "warning",
    instruction:
      "Add a meta description of roughly 70–160 characters that summarizes the page and gives a reason to click.",
    suggestedValue: "Compare kids clothing sizes with our size chart.",
  },
];

describe("buildActionPlan", () => {
  it("keeps the ranked order, most important fix first, with plain reasons and a way to verify", () => {
    const plan = buildActionPlan({
      auditId: "audit_1",
      total: 3,
      fixes: FIXES,
    });

    expect(plan.auditId).toBe("audit_1");
    expect(plan.total).toBe(3);
    expect(plan.fixes.map((fix) => fix.rank)).toEqual([1, 2]);
    expect(plan.fixes.map((fix) => fix.pageUrl)).toEqual([HOME, SIZING]);
    expect(plan.fixes[0]).toMatchObject({
      issueType: "missing-title",
      issue: "Missing title tag",
      priority: 1,
      severity: "critical",
      suggestedValue: "Kids Clothing Online | Kids Shop",
    });
    expect(plan.fixes[0]?.whyItMatters).toContain("title");
    expect(plan.fixes[0]?.howToVerify).toContain("<title>");
    expect(plan.fixes[1]?.howToVerify).toContain("meta description");
  });

  it("falls back to the issue type for an unknown issue instead of throwing", () => {
    const plan = buildActionPlan({
      auditId: "audit_1",
      total: 1,
      fixes: [
        {
          pageUrl: HOME,
          issueType: "some-future-issue",
          priority: 3,
          severity: "info",
          instruction: "Fix it.",
          suggestedValue: "",
        },
      ],
    });

    expect(plan.fixes[0]).toMatchObject({
      issue: "some-future-issue",
      whyItMatters: "The site audit flagged this page for this issue.",
    });
    expect(plan.fixes[0]?.howToVerify).toContain("some-future-issue");
  });
});

describe("action plan block", () => {
  it("round-trips the plan and strips only the block from the prose", () => {
    const plan = buildActionPlan({
      auditId: "audit_1",
      total: 2,
      fixes: FIXES,
    });
    const answer = `Start with the homepage title.\n\n${renderActionPlanBlock(plan)}`;

    const parsed = parseActionPlan(answer);

    expect(parsed.plan).toEqual(plan);
    expect(parsed.prose).toBe("Start with the homepage title.");
  });

  it("leaves an answer without a block unchanged", () => {
    expect(parseActionPlan("Just a plain answer.")).toEqual({
      prose: "Just a plain answer.",
      plan: null,
    });
  });

  it("keeps a malformed block in the prose instead of dropping it", () => {
    const answer = "Plain answer.\n<!-- action-plan: {not json} -->";
    expect(parseActionPlan(answer)).toEqual({ prose: answer, plan: null });
  });
});

describe("parseTopFixesOutput", () => {
  const structured = JSON.stringify({
    auditId: "audit_1",
    total: 2,
    fixes: FIXES,
  });

  it("reads the structured last line of the audit_top_fixes text", () => {
    const text = [
      "Audit audit_1: 2 fixes, most important fix first.",
      "1. [critical] Missing title tag ...",
      structured,
    ].join("\n");

    expect(parseTopFixesOutput(text)).toEqual({
      auditId: "audit_1",
      total: 2,
      fixes: FIXES,
    });
  });

  it("returns null for plain text or an unexpected shape", () => {
    expect(parseTopFixesOutput("No audits exist for this project yet.")).toBe(
      null,
    );
    expect(parseTopFixesOutput('{"unexpected": true}')).toBe(null);
  });
});
