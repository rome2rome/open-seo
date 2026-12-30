import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { TurnStatus } from "@/types/schemas/agent";
import {
  buildActionPlan,
  renderActionPlanBlock,
} from "@/shared/agentActionPlan";
import { Conversation } from "./Conversation";

vi.mock("@/serverFunctions/agent", () => ({}));
vi.mock("@/serverFunctions/audit", () => ({ exportAuditFixPack: vi.fn() }));

it("shows only saved report cards below the response when progress is collapsed", () => {
  const sources = { title: "Get AI visibility sources", url: "/sources" };
  const save = {
    title: "Save report",
    changesProject: true,
    report: { title: "Site audit", savedAt: Date.now() },
  };
  const html = renderToStaticMarkup(
    createElement(Conversation, {
      projectId: "p1",
      retry: vi.fn(),
      reply: vi.fn(),
      turns: [
        {
          id: crypto.randomUUID(),
          position: 1,
          startedAt: new Date(Date.now() - 125000).toISOString(),
          updatedAt: new Date().toISOString(),
          question: "Audit my site",
          answer: "",
          rating: null,
          error: null,
          status: TurnStatus.Running,
          activity: [
            sources,
            {
              title: "Update project context",
              changesProject: true,
              url: "/context",
            },
            {
              ...save,
              url: "/saved",
              report: { ...save.report, title: "First draft" },
            },
            { ...save, url: "/saved" },
            { ...save, url: "/other" },
            { ...sources, failed: true },
            { ...save, failed: true, url: "/failed" },
            { ...save, startedAt: Date.now(), url: "/pending" },
          ],
        },
      ],
    }),
  );
  expect(html).toContain("Working for 2m 5s");
  expect(html).not.toContain("First draft");
  expect(html).toContain("Site audit");
  expect(html).not.toContain("Update project context");
  expect(html).not.toContain(sources.title);
  expect(html).not.toContain("Failed");
  expect(html.match(/href="[^"]+"/g)).toEqual([
    'href="/saved"',
    'href="/other"',
  ]);
});

it("offers to continue a partial answer only when sending is available", () => {
  const turn = {
    id: crypto.randomUUID(),
    position: 1,
    startedAt: null,
    updatedAt: new Date().toISOString(),
    question: "Audit my site",
    answer: "The homepage has two titles.",
    rating: null,
    error: "INSUFFICIENT_CREDITS",
    status: TurnStatus.Failed,
    activity: [],
  };
  const render = (retry?: () => void) =>
    renderToStaticMarkup(
      createElement(Conversation, {
        projectId: "p1",
        turns: [turn],
        reply: vi.fn(),
        retry,
      }),
    );
  const blocked = render();
  expect(blocked).toContain(turn.answer);
  expect(blocked).not.toContain("Continue");
  expect(render(vi.fn())).toContain("Continue");
});

it("renders a structured action plan under the reply, most important fix first", () => {
  const plan = buildActionPlan({
    auditId: "audit_1",
    total: 2,
    fixes: [
      {
        pageUrl: "https://shop.example/",
        issueType: "missing-title",
        priority: 1,
        severity: "critical",
        instruction: "Add a unique <title>.",
        suggestedValue: "Kids Clothing Online | Kids Shop",
      },
      {
        pageUrl: "https://shop.example/sizing",
        issueType: "missing-meta-description",
        priority: 2,
        severity: "warning",
        instruction: "Add a meta description.",
        suggestedValue: "Compare kids clothing sizes.",
      },
    ],
  });
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(Conversation, {
        projectId: "p1",
        reply: vi.fn(),
        turns: [
          {
            id: crypto.randomUUID(),
            position: 1,
            startedAt: null,
            updatedAt: new Date().toISOString(),
            question: "Why is my traffic dropping?",
            answer: `Start with the homepage title.\n\n${renderActionPlanBlock(plan)}`,
            rating: null,
            error: "INTERNAL_ERROR",
            status: TurnStatus.Failed,
            activity: [],
          },
        ],
      }),
    ),
  );

  expect(html).toContain("Action plan");
  expect(html).toContain("Approve → export fix pack");
  expect(html).toContain("Why it matters");
  expect(html).toContain("How to verify it worked");
  expect(html).not.toContain("action-plan:");
  expect(html.indexOf("Missing title tag")).toBeGreaterThan(-1);
  expect(html.indexOf("Missing title tag")).toBeLessThan(
    html.indexOf("Missing meta description"),
  );
});
