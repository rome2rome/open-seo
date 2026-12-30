import { wrapLanguageModel } from "ai";
import { AppError } from "@/server/lib/errors";
import { getAgentModel } from "@/server/lib/openrouter";

const MAX_TOOL_CALLS = 1000;

export async function turnModel() {
  const provider = await getAgentModel();
  if (!provider) throw new AppError("AUTH_CONFIG_MISSING");
  // Skill loading and discovery run inside the SDK, before we dispatch project tools.
  let calls = 0;
  const model = wrapLanguageModel({
    model: provider,
    middleware: {
      specificationVersion: "v4",
      async wrapStream({ doStream }) {
        const result = await doStream();
        return {
          ...result,
          stream: result.stream.pipeThrough(
            new TransformStream({
              transform(part, controller) {
                if (part.type === "tool-call" && ++calls > MAX_TOOL_CALLS)
                  return;
                controller.enqueue(part);
              },
            }),
          ),
        };
      },
    },
  });
  return { model, exhausted: () => calls >= MAX_TOOL_CALLS };
}
