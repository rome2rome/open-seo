/**
 * Turns an `audit_top_fixes` tool result into the turn's structured action
 * plan and appends the machine-readable plan block to the final answer.
 */
import type { ToolResultPart } from "ai";
import type { Turn } from "@/types/schemas/agent";
import {
  buildActionPlan,
  parseTopFixesOutput,
  renderActionPlanBlock,
  type ActionPlan,
} from "@/shared/agentActionPlan";

function toolOutputText(output: ToolResultPart["output"]): string | null {
  if (output.type === "text") return output.value;
  if (output.type === "content")
    return output.value
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("\n");
  return null;
}

/**
 * Reads the structured summary out of an `audit_top_fixes` result and builds
 * the ordered plan. Other tools, and failed results, return null.
 */
export function actionPlanFromToolResult(
  toolName: string,
  output: ToolResultPart["output"],
): ActionPlan | null {
  if (toolName !== "audit_top_fixes") return null;
  const text = toolOutputText(output);
  if (!text) return null;
  const summary = parseTopFixesOutput(text);
  return summary ? buildActionPlan(summary) : null;
}

/** Appends the plan block once, on the final answer of the turn. */
export function appendActionPlan(
  turn: Pick<Turn, "answer">,
  plan: ActionPlan | null,
  reportOnly: boolean | undefined,
): boolean {
  if (!plan || reportOnly) return false;
  turn.answer = `${turn.answer.trimEnd()}\n\n${renderActionPlanBlock(plan)}`;
  return true;
}
