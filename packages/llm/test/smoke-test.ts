import { createLlmAdapter } from "../src/index";
import { acceptsEndpointOverride } from "../../llm-adapters/src/index";
import { readAssistantText } from "../../llm-core/src/index";
import { readLLMConfig } from "../../config/src/index";
import "dotenv/config";

async function main(): Promise<void> {
    const adapter = createLlmAdapter(readLLMConfig(process.env, { acceptsEndpointOverride }));

    const response = await adapter.generate({
        structuredOutput: {
            name: "smoke_answer", schema: { type: "object" as const, properties: { answer: { type: "string" as const } }, required: ["answer"], additionalProperties: false },
        },
        messages: [
            {
                role: "user",
                content: "Return JSON with one string property named answer introducing TypeScript.",
            },
        ],
    });

    console.log("Model response:", readAssistantText(response));
}

main().catch((error: unknown) => {
    console.error("Smoke test failed:", error);
    process.exitCode = 1;
});
