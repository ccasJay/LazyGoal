import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const modelId = "deepseek-v4-1-flash-1017";

export async function prepareMistralSettings(home, source = join(homedir(), ".lazygoal", "settings.json")) {
  let settings;
  try {
    settings = JSON.parse(await readFile(source, "utf8"));
  } catch {
    throw Error("Cannot read the local LazyGoal settings for the Mistral model.");
  }
  const connections = Object.values(settings.providers?.["openai-compatible"] ?? {});
  const matches = connections.filter(connection => connection.baseUrl === "https://api.mistral.ai/v1"
    && typeof connection.apiKey === "string" && connection.apiKey.trim()
    && Array.isArray(connection.models) && connection.models.some(model => model.id === modelId));
  if (matches.length !== 1) {
    throw Error("Expected exactly one configured Mistral connection with deepseek-v4-1-flash-1017 and an API key.");
  }
  const connection = matches[0];
  const model = connection.models.find(candidate => candidate.id === modelId);
  const isolated = {
    providers: { "openai-compatible": { mistral: { baseUrl: connection.baseUrl, apiKey: connection.apiKey, models: [model] } } },
    selection: { family: "openai-compatible", name: "mistral", model: modelId },
  };
  await writeFile(join(home, "settings.json"), JSON.stringify(isolated, null, 2) + "\n", { mode: 0o600, flag: "wx" });
}
