import assert from "node:assert/strict";
import { test } from "node:test";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { supportsParallelRead, ToolDispatcher } from "../src/tool-dispatcher";

function createRead(id: string, runs: string[], fail = false) {
    const registration = createTestToolRegistration({
        definition: {
            id: "read_file", description: "Test read", isReadOnly: true,
            inputBinding: createTestBinding("test.read.dispatch", openObjectSchema()),
        },
        parallelRead: true,
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() { return { kind: "success", output: id, summary: id }; },
    });
    return {
        registration,
        action: { toolId: "read_file", actionId: id, input: { path: id } },
        async execute() {
            runs.push(id);
            if (fail) throw new Error("read failed");
            return { kind: "success", output: id, summary: id } as const;
        },
    };
}

test("并发要求显式声明、只读、无流式输出和可安全重放", () => {
    const tool = createRead("a", []);
    const { registration } = tool;
    const { parallelRead: _flag, ...plain } = registration;
    assert.ok(supportsParallelRead(tool));
    assert.equal(supportsParallelRead({ ...tool, registration: plain }), false);
    assert.equal(supportsParallelRead({ ...tool, registration: { ...registration, replayPolicy: "manual" } }), false);
    assert.equal(supportsParallelRead({ ...tool, registration: { ...registration, kind: "program" } }), false);
    assert.equal(supportsParallelRead({ ...tool, stream: () => {} }), false);
    const definition = { ...registration.definition, isReadOnly: false };
    assert.equal(supportsParallelRead({ ...tool, registration: { ...registration, definition } }), false);
});

test("预读失败留给对应动作，瞬时重试不重放同批其他读取", async () => {
    const runs: string[] = [];
    const dispatcher = new ToolDispatcher();
    const first = createRead("first", runs);
    const second = createRead("second", runs, true);
    const bound = await dispatcher.bind(first, undefined, [second.action, second.action],
        async () => ({ tool: second, plan: undefined }));
    await bound.execute();
    assert.deepEqual(runs, ["first", "second"]);
    const next = await dispatcher.bind(second, undefined, [], async () => undefined);
    await assert.rejects(next.execute(), /read failed/u);
    assert.deepEqual(runs, ["first", "second"]);
    await assert.rejects(next.execute(), /read failed/u);
    assert.deepEqual(runs, ["first", "second", "second"]);
});

test("注册、规范化参数或沙箱改变后不得复用预读结果", async () => {
    for (const change of ["registration", "input", "sandbox", "unchanged"]) {
        const runs: string[] = [];
        const first = createRead("first", runs);
        const second = createRead("second", runs);
        const dispatcher = new ToolDispatcher();
        const queued = await dispatcher.bind(first, undefined, [second.action],
            async () => ({ tool: second, plan: undefined }));
        await queued.execute();
        const plan = { workspaceRoot: "/work", scope: { extraFiles: [], network: "none" as const } };
        const fresh = change === "registration" ? createRead("second", runs)
            : change === "input" ? { ...second, action: { ...second.action, input: { path: "changed" } } } : second;
        const next = await dispatcher.bind(fresh, change === "sandbox" ? plan : undefined, [], async () => undefined);
        await next.execute();
        assert.equal(runs.length, change === "unchanged" ? 2 : 3, change);
    }
});
