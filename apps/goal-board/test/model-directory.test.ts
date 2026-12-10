import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import type { BrowserModelCatalog, BrowserModelSources } from "../../../packages/web-contracts/src/index";

async function directoryModule() {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    return await import("../src/model-directory");
  } finally {
    if (previous === undefined) Reflect.deleteProperty(globalThis, "window");
    else Object.defineProperty(globalThis, "window", previous);
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

const primary = { name: "main", kind: "openai", label: "Primary", active: true };
const secondary = { name: "go", kind: "opencode-go", label: "OpenCode Go", active: false };
const allSources: BrowserModelSources = {
  current: { family: primary.kind, name: primary.name, modelId: "old" },
  sources: [primary, secondary],
};
const goal = { kind: "goal", goalId: "goal-1", runId: "run-1" } as const;

function catalog(name: string, modelId: string): BrowserModelCatalog {
  return {
    provider: name, name, currentModelId: modelId,
    models: [{ id: modelId, displayName: modelId, availabilitySource: "live", metadataSource: "live", selectable: true }],
  };
}

test("preload reuses default directory and a late read preserves the confirmed selection", async () => {
  const { createModelDirectory, directoryValue, modelSourceKey } = await directoryModule();
  const initial = deferred<BrowserModelCatalog>();
  const calls: string[] = [];
  const chosen = catalog("go", "new");
  const directory = createModelDirectory({
    async listModelSources() { calls.push("sources"); return allSources; },
    listModels(target) { calls.push(target?.name ?? "default"); return target?.name === "go" ? Promise.resolve(chosen) : initial.promise; },
  });
  directory.activate(goal);
  directory.activate(goal);
  await setImmediate();
  assert.deepEqual(calls, ["sources", "default", "go"]);
  const freshness = directory.refreshCurrent(goal);
  const version = directory.selectionConnectionVersion(goal, chosen);
  directory.confirm(goal, chosen, "new", version);
  initial.resolve(catalog("main", "old"));
  assert.equal(await freshness, false);
  assert.equal(directoryValue(directory.view(goal).current)?.currentModelId, "new");
  assert.equal(directory.view(goal).currentSource, modelSourceKey("opencode-go", "go"));
  assert.equal(directoryValue(directory.view(goal).groups.get(modelSourceKey("openai", "main")))?.currentModelId, "old");
});

test("Provider deletion discards a late group request and leaves other groups intact", async () => {
  const { createModelDirectory, directoryValue, modelSourceKey } = await directoryModule();
  let sources = allSources;
  const pending = deferred<BrowserModelCatalog>();
  const calls: string[] = [];
  const directory = createModelDirectory({
    async listModelSources() { calls.push("sources"); return sources; },
    listModels(target) {
      calls.push(target?.name ?? "default");
      return target?.name === "go" ? pending.promise : Promise.resolve(catalog("main", "old"));
    },
  });
  directory.activate(goal);
  await setImmediate();
  sources = { ...allSources, sources: [primary] };
  directory.invalidate([{ family: "opencode-go", name: "go", deleted: true }], goal);
  assert.deepEqual(directoryValue(directory.view(goal).sources)?.sources, [primary]);
  pending.resolve(catalog("go", "obsolete"));
  await setImmediate();
  assert.equal(directory.view(goal).groups.has(modelSourceKey("opencode-go", "go")), false);
  assert.deepEqual(calls, ["sources", "default", "go", "sources"]);
});

test("switching Run or draft generation invalidates the old directory and its pending results", async () => {
  const { createModelDirectory, directoryValue } = await directoryModule();
  const old = deferred<BrowserModelCatalog>();
  const draft = deferred<BrowserModelCatalog>();
  let drafts = 0;
  const directory = createModelDirectory({
    async listModelSources() { return { ...allSources, sources: [primary] }; },
    listModels(target) {
      if (target?.runId === "run-1") return old.promise;
      if (target?.runId === undefined && ++drafts === 1) return draft.promise;
      return Promise.resolve(catalog("main", "current"));
    },
  });
  const next = { ...goal, runId: "run-2" };
  const firstDraft = { kind: "draft", generation: 1 } as const;
  const secondDraft = { ...firstDraft, generation: 2 };
  directory.activate(goal);
  await setImmediate();
  directory.activate(next);
  old.resolve(catalog("main", "obsolete"));
  await setImmediate();
  assert.equal(directoryValue(directory.view(next).current)?.currentModelId, "current");
  assert.equal(directory.view(goal).current.kind, "idle");
  directory.activate(firstDraft);
  await setImmediate();
  directory.activate(secondDraft);
  draft.resolve(catalog("main", "obsolete"));
  await setImmediate();
  assert.equal(directoryValue(directory.view(secondDraft).current)?.currentModelId, "current");
  assert.equal(directory.view(firstDraft).current.kind, "idle");
});

test("manual refresh keeps valid rows and retries only the failed group", async () => {
  const { createModelDirectory, directoryValue, modelSourceKey } = await directoryModule();
  const calls: string[] = [];
  let outage = false;
  const directory = createModelDirectory({
    async listModelSources() { calls.push("sources"); return allSources; },
    async listModels(target) {
      calls.push(target?.name ?? "default");
      if (target?.name === "go" && outage) throw new Error("provider down");
      return catalog(target?.name ?? "main", "old");
    },
  });
  directory.activate(goal);
  await setImmediate();
  outage = true;
  directory.refresh(goal);
  await setImmediate();
  const key = modelSourceKey(secondary.kind, secondary.name);
  const group = directory.view(goal).groups.get(key);
  assert.equal(group?.kind, "failed");
  assert.equal(directoryValue(group)?.currentModelId, "old");
  assert.equal(directory.view(goal).current.kind, "ready");
  outage = false;
  calls.length = 0;
  directory.retryGroup(goal, secondary);
  await setImmediate();
  assert.deepEqual(calls, ["go"]);
  assert.equal(directory.view(goal).groups.get(key)?.kind, "ready");
});

test("a draft without a selected model reads candidates from the first declared source", async () => {
  const { createModelDirectory, directoryValue, modelSourceKey } = await directoryModule();
  const calls: string[] = [];
  const draft = { kind: "draft", generation: 1 } as const;
  const directory = createModelDirectory({
    async listModelSources() { calls.push("sources"); return { sources: [{ ...primary, active: false }] }; },
    listModels(target) { calls.push(target?.name ?? "default"); return Promise.resolve(catalog("main", "gpt-4o-mini")); },
  });
  directory.activate(draft);
  await setImmediate();
  assert.deepEqual(calls, ["sources", "default", "main"]);
  assert.equal(directoryValue(directory.view(draft).current)?.currentModelId, "gpt-4o-mini");
  assert.equal(directory.view(draft).currentSource, modelSourceKey(primary.kind, primary.name));
});

test("a Home without a provider connection reports an empty source list and no current model", async () => {
  const { createModelDirectory, directoryValue } = await directoryModule();
  const draft = { kind: "draft", generation: 1 } as const;
  const directory = createModelDirectory({
    async listModelSources() { return { sources: [] }; },
    async listModels() { throw new Error("The model catalog is unavailable."); },
  });
  directory.activate(draft);
  await setImmediate();
  assert.deepEqual(directoryValue(directory.view(draft).sources), { sources: [] });
  assert.equal(directory.view(draft).current.kind, "failed");
});

test("草稿只预选受信端点的精确推荐项或唯一已证实能力的模型", async () => {
  const { initialDraftModel, modelSourceKey } = await directoryModule();
  const item = (id: string, confirmed = true) => ({ id, displayName: "Shared label", selectable: true,
    availabilitySource: "live" as const, metadataSource: "live" as const, contextWindowTokens: 32000,
    agentCapabilitiesConfirmed: confirmed });
  const source = { kind: "openai-compatible", name: "work", endpointHost: "api.mistral.ai", label: "Work", active: true };
  const view = (models: ReturnType<typeof item>[], sources = [source], name = source.name) => ({
    sources: { kind: "ready" as const, value: { sources } }, current: { kind: "idle" as const },
    groups: new Map([[modelSourceKey(source.kind, source.name), { kind: "ready" as const,
      value: { provider: name, name, models, currentModelId: "first-but-not-recommended" } }]]),
  });
  const fav = item("mistral-small-latest"), first = item("first-but-not-recommended");
  assert.deepEqual(initialDraftModel(view([first, fav])), { name: "work", modelId: fav.id });
  assert.deepEqual(initialDraftModel(view([first])), { name: "work", modelId: first.id });
  assert.equal(initialDraftModel(view([first, item("other")])), undefined);
  assert.equal(initialDraftModel(view([first, fav], [{ ...source, endpointHost: "example.invalid" }])), undefined);
  assert.equal(initialDraftModel(view([first], [source, { ...source, name: "work2" }])), undefined);
  assert.equal(initialDraftModel(view([first], [source], "another-connection")), undefined);
  assert.equal(initialDraftModel(view([item("unknown", false)])), undefined);
  assert.equal(initialDraftModel(view([{ ...fav, selectable: false }])), undefined);
  assert.equal(initialDraftModel(view([{ ...fav, contextWindowTokens: 0 }])), undefined);
});
