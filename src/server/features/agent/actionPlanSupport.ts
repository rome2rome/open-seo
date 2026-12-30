/**
 * Shared pieces of the SEO action-plan agent tools (SearchAtlas Atlas Agent /
 * NEXT model): the action shape `createActionPlanTools` wires into chat and the
 * failure text pattern that keeps tool errors readable, never thrown.
 */
import { z } from "zod";
import type { Activity } from "@/types/schemas/agent";
import { asAppError } from "@/server/lib/errors";
import type { ToolContext } from "@/server/mcp/context";

/** Mirrors `AgentTool` in tools.ts; kept local to avoid a module cycle. */
export type ActionPlanTool = {
  detail?: (input: unknown) => string | undefined;
  title: string;
  changesProject?: boolean;
  run: (
    input: unknown,
    context: ToolContext,
    activity: Activity,
  ) => Promise<{
    text: string;
    images: { data: string; mimeType: string }[];
  }>;
};

/** Tool error text the agent can read and act on, never a thrown failure. */
export function failureText(error: unknown, fallback: string): string {
  if (error instanceof z.ZodError) {
    const issues = error.issues.map((issue) => issue.message).join("; ");
    return `The tool input was invalid: ${issues}. Check the input schema.`;
  }
  return asAppError(error)?.message ?? fallback;
}
