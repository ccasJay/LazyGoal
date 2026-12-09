import assert from "node:assert/strict";
import { test } from "node:test";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { createTriggerBrowserSessionPort } from "../src/browser-session-port";
import type { ProjectInstance } from "../src/project-instance";
import type { RuntimeComposition, WorkerScheduler } from "../src/runtime/index";

test("submitted desktop continuations replay only the same purpose and exact Skill binding", async () => {
    const triggers = new TriggerStore(":memory:");
    const selected = { id: "global:review", version: "a".repeat(64) };
    const content = "Review the current task", goalId = "goal", runId = "run";
    // Receipt lookup must not scan the current filesystem, rerun a Worker, or generate a new Goal.
    const port = createTriggerBrowserSessionPort({
        externalId: "desktop",
        root: { abortController: new AbortController() } as RuntimeComposition,
        project: { isClosing: false } as ProjectInstance,
        scheduler: {} as WorkerScheduler, triggers,
        goals: {} as JsonFileGoalStore,
        resolveModelSelection: async () => { throw new Error("Unexpected admission"); },
    });
    try {
        for (const [id, payload] of [
            ["selected", { skillSelection: selected }], ["clear", { skillSelection: null }],
            ["unchanged", {}], ["spec", { purpose: "spec" }],
        ] as const) {
            triggers.receive({ id, type: "instruction", name: "Continue", target: "supervisor",
                source: { role: "external", externalId: "desktop" }, goalId, replyTo: "terminal",
                payload: { action: "continue", runId, content, ...payload }, sentAt: "2025-05-03T00:00:00Z" });
        }
        for (const [inputId, bindings] of [
            ["selected", [{ skillSelection: selected }, {}, { skillSelection: null }, { skillSelection: { ...selected, version: "b".repeat(64) } }]],
            ["clear", [{ skillSelection: null }, {}, { skillSelection: selected }]],
            ["unchanged", [{}, { skillSelection: null }, { skillSelection: selected }]],
        ] as const) {
            for (const [index, binding] of bindings.entries()) {
                const result = await port.submit(goalId, { kind: "message", inputId, content, runId, ...binding });
                if (index === 0) assert.ok(result.ok && result.existing);
                else assert.deepEqual(result, { ok: false, error: "INPUT_CONFLICT" });
            }
        }
        const spec = await port.submit(goalId, { kind: "spec", inputId: "spec", content });
        assert.ok(spec.ok && spec.existing && spec.receipt.kind === "spec");
        for (const binding of [{}, { skillSelection: null }, { skillSelection: selected }]) {
            assert.deepEqual(await port.submit(goalId, { kind: "message", inputId: "spec", runId, content, ...binding }),
                { ok: false, error: "INPUT_CONFLICT" });
        }
    } finally { triggers.close(); }
});
