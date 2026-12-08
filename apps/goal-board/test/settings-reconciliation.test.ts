import assert from "node:assert/strict";
import { test } from "node:test";
import { buildConnectionEdit, createConnectionDraft, createModelDraft } from "../src/settings-draft";
import type { BrowserSettingsConnection } from "../../../packages/web-contracts/src/index";

const path = ["providers", "openai-compatible", "gateway"];
const baseline: BrowserSettingsConnection = {
    family: "openai-compatible", name: "gateway", baseURL: "https://old.example.invalid/v1",
    hasApiKey: true, apiKeyMask: "****",
    models: [
        { id: "alpha", displayName: "Alpha", contextWindowTokens: 1000, tools: true },
        { id: "beta", displayName: "Beta", contextWindowTokens: 2000, maxOutputTokens: 250 },
    ],
};

test("an untouched endpoint, credential and concurrently added model survive a capacity edit at a moved index", () => {
    const draft = createConnectionDraft(baseline);
    const latest = { ...baseline, baseURL: "https://new.example.invalid/v1", models: [
        { id: "new", displayName: "New", contextWindowTokens: 900 },
        { ...baseline.models[1]!, maxOutputTokens: 500 },
        baseline.models[0]!,
    ] };
    const edited = { ...draft, models: [{ ...draft.models[0]!, contextWindow: "1500" }, draft.models[1]!] };
    assert.deepEqual(buildConnectionEdit(baseline, edited, { latest, versionChanged: true }), {
        kind: "edits", edits: [{ path: [...path, "models", 2, "contextWindow"], value: 1500 }],
    });
});

test("same-field changes require a choice, which never changes independent edits", () => {
    const original = createConnectionDraft(baseline);
    const draft = { ...original, baseURL: "https://mine.example.invalid/v1",
        models: [original.models[0]!, { ...original.models[1]!, maxOutputTokens: "" }] };
    const latest = { ...baseline, baseURL: "https://other.example.invalid/v1" };
    const initial = { latest, versionChanged: true };
    assert.deepEqual(buildConnectionEdit(baseline, draft, initial), { kind: "conflicts", fields: ["Endpoint"] });
    const removal = { path: [...path, "models", 1, "maxOutputTokens"] };
    assert.deepEqual(buildConnectionEdit(baseline, draft, { ...initial, choice: "latest" }), {
        kind: "edits", edits: [removal],
    });
    assert.deepEqual(buildConnectionEdit(baseline, draft, { ...initial, choice: "draft" }), {
        kind: "edits", edits: [{ path: [...path, "baseUrl"], value: draft.baseURL }, removal],
    });
});

test("model additions, removals and external changes reconcile by model identity", () => {
    const original = createConnectionDraft(baseline);
    const newModel = { ...createModelDraft(), id: "local", contextWindow: "500" };
    const draft = { ...original, models: [original.models[1]!, newModel] };
    const latest = { ...baseline, models: [
        baseline.models[1]!, { ...baseline.models[0]!, reasoningEfforts: ["medium"] as const },
        { id: "remote", displayName: "Remote", contextWindowTokens: 900 },
    ] };
    const initial = { latest, versionChanged: true };
    assert.deepEqual(buildConnectionEdit(baseline, draft, initial), { kind: "conflicts", fields: ['Remove model "alpha"'] });
    assert.deepEqual(buildConnectionEdit(baseline, draft, { ...initial, choice: "draft" }), {
        kind: "edits", edits: [
            { path: [...path, "models", 1] },
            { path: [...path, "models", 2], value: { id: "local", contextWindow: 500 } },
        ],
    });
    assert.deepEqual(buildConnectionEdit(baseline, draft, { ...initial, choice: "latest" }), {
        kind: "edits", edits: [{ path: [...path, "models", 3], value: { id: "local", contextWindow: 500 } }],
    });
});

test("a changed version does not infer equality of stored credentials from a matching mask", () => {
    const original = createConnectionDraft(baseline);
    const edit = { ...original, apiKey: "offline-fixture-token" };
    const guard = { latest: baseline, versionChanged: true };
    assert.deepEqual(buildConnectionEdit(baseline, edit, guard), {
        kind: "conflicts", fields: ["API key (saved keys cannot be compared)"],
    });
    assert.deepEqual(buildConnectionEdit(baseline, edit, { ...guard, choice: "latest" }), { kind: "edits", edits: [] });
    const change = buildConnectionEdit(baseline, edit, { ...guard, choice: "draft" });
    assert.equal(change.kind === "edits" && change.edits[0]?.value === edit.apiKey, true);
});
