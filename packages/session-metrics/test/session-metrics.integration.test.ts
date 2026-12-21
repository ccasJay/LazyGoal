import { toolResponseFixture } from "../../agent/test/tool-response-fixture";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { TransientModelRequestFailure } from "../../execution-control/src/index";
import type { LLMAdapter } from "../../llm-core/src/index";
import type { LLMRequest, LLMResponse } from "../../llm-core/src/index";
import { createCompositionRoot } from "../../../apps/goal-server/src/composition-root";

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

class BlockingReportedUsageAdapter implements LLMAdapter {
    readonly provider = "openai";
    readonly entered = deferred<void>();
    private readonly response = deferred<LLMResponse>();
    requests = 0;

    async generate(request: LLMRequest): Promise<LLMResponse> {
        void request;
        this.requests += 1;
        if (this.requests === 1) throw new TransientModelRequestFailure("rate_limited", { status: 429 });
        this.entered.resolve();
        return this.response.promise;
    }

    finish(): void {
        this.response.resolve({
            ...toolResponseFixture(JSON.stringify({
                result: {
                    kind: "complete",
                    summary: "完成",
                    evidenceSequences: [],
                    memoryPatch: null,
                    contextNotes: null,
                },
            })),
            providerMetadata: {
                usage: { inputTokens: 120, outputTokens: 24, reasoningTokens: 17, cachedInputTokens: 5 },
            },
        });
    }
}

test("组合根的 HTTP 指标只计入重试中的成功调用，重建后不重复累计", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "lazygoal-session-metrics-integration-"));
    const dataDirectory = join(workspace, "runtime-data");
    const adapter = new BlockingReportedUsageAdapter();
    const profile = {
        id: "integration-profile",
        name: "Integration Profile",
        systemPrompt: "Complete the requested task.",
        instructions: [],
        toolIds: [],
    };
    const closeRoot = async (root: Awaited<ReturnType<typeof createCompositionRoot>>): Promise<void> => {
        // HTTP 是应用自有资源：实例注册表关闭不包含它，需由宿主显式清理。
        await root.httpService.close().catch(() => undefined);
        await root.resources.closeAll().catch(() => undefined);
    };
    let firstRoot: Awaited<ReturnType<typeof createCompositionRoot>> | undefined;
    let secondRoot: Awaited<ReturnType<typeof createCompositionRoot>> | undefined;
    let execution: Promise<void> | undefined;

    try {
        firstRoot = await createCompositionRoot({
            cwd: workspace,
            dataDirectory,
            env: { LAZYGOAL_HOME: join(workspace, "lazygoal-home") },
            adapter,
            agentScope: "headless",
            goalIdGenerator: () => "goal-metrics-integration",
            runIdGenerator: () => "run-metrics-integration",
        });
        assert.equal(firstRoot.goalsDirectory, join(dataDirectory, "goals"));

        execution = firstRoot.launcher.launch({
            goalId: "goal-metrics-integration",
            intent: "Complete one model step",
        }).then(() => undefined);
        await adapter.entered.promise;

        const occupiedServer = createServer();
        await new Promise<void>((resolve) => occupiedServer.listen(0, "127.0.0.1", resolve));
        const occupiedAddress = occupiedServer.address();
        assert.ok(occupiedAddress && typeof occupiedAddress !== "string");
        try {
            await assert.rejects(
                firstRoot.httpService.start(occupiedAddress.port),
                /EADDRINUSE/,
            );
        } finally {
            await new Promise<void>((resolve, reject) => {
                occupiedServer.close((error) => error === undefined ? resolve() : reject(error));
            });
        }

        // Root construction only mounts routes. This explicit start binds the loopback listener.
        const address = await firstRoot.httpService.start(0);
        assert.equal(address.host, "127.0.0.1");

        const activeResponse = await fetch(
            `${address.origin}/goals/goal-metrics-integration/metrics`,
        );
        assert.equal(activeResponse.status, 200);
        const activeSnapshot = await activeResponse.json() as Record<string, unknown>;
        assert.equal(activeSnapshot.goalId, "goal-metrics-integration");
        assert.equal(adapter.requests, 2);
        assert.equal(activeSnapshot.reportedCalls, 0);
        assert.equal(activeSnapshot.missingCalls, 1, "only the failed attempt is missing; the retry is still active");
        assert.equal(activeSnapshot.cachedInputTokens, null);

        adapter.finish();
        await execution;

        const updatedResponse = await fetch(
            `${address.origin}/goals/goal-metrics-integration/metrics`,
        );
        assert.equal(updatedResponse.status, 200);
        const updatedSnapshot = await updatedResponse.json() as Record<string, unknown>;
        assert.equal(updatedSnapshot.reportedCalls, 1);
        assert.equal(updatedSnapshot.missingCalls, 1);
        assert.equal(updatedSnapshot.coverage, "partial");
        assert.equal(updatedSnapshot.inputTokens, 120);
        assert.equal(updatedSnapshot.outputTokens, 24);
        assert.equal(updatedSnapshot.stepCount, 1);

        const jsonResponse = await fetch(
            `${address.origin}/goals/goal-metrics-integration/metrics`,
        );
        assert.equal(jsonResponse.status, 200);
        const persistedSnapshot = await jsonResponse.json() as Record<string, unknown>;
        assert.equal(persistedSnapshot.roundCount, 1);
        assert.equal(persistedSnapshot.cacheHitRate, 5 / 120);
        assert.equal(persistedSnapshot.cachedInputTokens, 5);
        assert.equal(persistedSnapshot.cacheMeasuredInputTokens, 120);

        await closeRoot(firstRoot);
        firstRoot = undefined;

        secondRoot = await createCompositionRoot({
            cwd: workspace,
            dataDirectory,
            env: { LAZYGOAL_HOME: join(workspace, "lazygoal-home") },
            adapter,
            agentScope: "headless",
        });
        const restoredAddress = await secondRoot.httpService.start(0);
        const restoredResponse = await fetch(
            `${restoredAddress.origin}/goals/goal-metrics-integration/metrics`,
        );
        assert.equal(restoredResponse.status, 200);
        const restoredSnapshot = await restoredResponse.json() as Record<string, unknown>;
        assert.equal(restoredSnapshot.inputTokens, 120);
        assert.equal(restoredSnapshot.outputTokens, 24);
        assert.equal(restoredSnapshot.reasoningTokens, 17);
        assert.equal(restoredSnapshot.nonReasoningOutputTokens, 7);
        assert.equal(restoredSnapshot.totalGenerationTokens, 24);
        assert.equal(restoredSnapshot.totalTokens, 144);
        assert.deepEqual(restoredSnapshot, persistedSnapshot);
    } finally {
        adapter.finish();
        await execution?.catch(() => undefined);
        if (firstRoot !== undefined) {
            await closeRoot(firstRoot);
        }
        if (secondRoot !== undefined) {
            await closeRoot(secondRoot);
        }
        await rm(workspace, { recursive: true, force: true });
    }
});
