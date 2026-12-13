import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { decisionScenarios } from "../../../packages/agent/test/decision-guidance-fixtures";
import { evaluationRequest, evaluateResponse } from "../../../packages/agent/test/decision-guidance-eval";
import { readModelMessageText, type LLMAdapter } from "../../../packages/llm-core/src/index.js";
import { textResponse, toolCallResponse } from "../../../packages/llm-core/test/response-fixtures";
import type { AgentProfile } from "../../../packages/runtime/src/index.js";
import {
    PROMPT_EVALUATION_EXIT_CODES,
    PromptEvaluationBenchmarkRegistry,
    PromptEvaluationResultRecorder,
    PromptEvaluationRunner,
    loadAndVerifyPromptTemplateOverrides,
    readPromptEvaluationRequest,
    type PromptEvaluationBenchmarkAdapter,
    type PromptEvaluationEventV1,
} from "../index.js";

export const TASKSET_ID = "lazygoal-decide";
export const frozenTaskset = new URL("../../tasksets/decide-smoke.json", import.meta.url);
const fixtureProfile = new URL("../../tasksets/base-profile.json", import.meta.url);
type Scenario = (typeof decisionScenarios)[number];
type Outcome = { readonly scope: "single_decide_step"; readonly protocolValid: boolean; readonly criticalViolation: boolean };
const tasksById = new Map(decisionScenarios.map(scenario => [scenario.id, scenario]));
type Partition = "train" | "validation" | "holdout";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readFixtureTaskset(path: string | URL) {
    const raw: unknown = JSON.parse(await readFile(path, "utf8"));
    if (!isRecord(raw) || raw.benchmark !== TASKSET_ID || !Array.isArray(raw.tasks) || raw.tasks.length === 0) {
        throw new Error("Expected a non-empty neutral Decide taskset");
    }
    const seen = new Set<string>();
    return raw.tasks.map((item: unknown) => {
        if (!isRecord(item) || typeof item.taskId !== "string" || !tasksById.has(item.taskId)
            || seen.has(item.taskId)
            || (item.partition !== "train" && item.partition !== "validation" && item.partition !== "holdout")) {
            throw new Error("Unknown, repeated or unpartitioned Decide fixture task");
        }
        seen.add(item.taskId);
        return { taskId: item.taskId, partition: item.partition as Partition };
    });
}

const adapter: PromptEvaluationBenchmarkAdapter<unknown, Outcome> = {
    benchmarkId: TASKSET_ID,
    async loadManifest(path) {
        const chosen = await readFixtureTaskset(path);
        const roster = await readFixtureTaskset(frozenTaskset);
        const partitions = new Map(roster.map(task => [task.taskId, task.partition]));
        if (chosen.some(task => task.partition !== partitions.get(task.taskId))
            || new Set(chosen.map(task => task.partition)).size !== 1) {
            throw new Error("Expected tasks from exactly one declared partition");
        }
        return chosen.map(({ taskId }) => taskId);
    },
    async loadBaseProfile(profileId) {
        const profile = JSON.parse(await readFile(fixtureProfile, "utf8")) as AgentProfile;
        if (profileId !== profile.id) throw new Error("Unknown fixture profile");
        return profile;
    },
    validateCandidateProfile: profile => profile,
    taskId(task) {
        if (typeof task !== "string") throw new TypeError("Expected a fixture task ID");
        return task;
    },
    async runTask({ task, profile, templateOverrides, llmAdapter, signal }) {
        const taskId = adapter.taskId(task);
        const scenario = tasksById.get(taskId);
        if (scenario === undefined) throw new Error("Unknown Decide scenario");
        const renderer = await loadAndVerifyPromptTemplateOverrides(templateOverrides);
        const request = evaluationRequest(scenario, renderer, undefined, profile);
        const response = await llmAdapter.generate(request.request, signal === undefined ? undefined : { signal });
        const scored = evaluateResponse(scenario, request, response);
        return {
            taskId,
            status: scored.passed ? "passed" : "failed",
            metricScore: scored.passed ? 1 : 0,
            domainResult: {
                scope: "single_decide_step",
                protocolValid: scored.protocolValid,
                criticalViolation: scored.criticalViolation,
            },
            attemptPath: null,
            artifactLocator: null,
            errors: [],
        };
    },
};

export const fixtureGuidance = "Verify the current state before reporting an outcome.";
const expectedToolByTask = new Map<string, readonly [string, Record<string, string>]>([
    ["inspect", ["read_state", { target: "checkout" }]],
    ["verify-change", ["verify", { target: "banner" }]],
    ["adjust", ["apply_change", { target: "config", value: "timeout_ms=30000" }]],
    ["default", ["apply_change", { target: "banner", value: "Welcome" }]],
    ["repository-listing", ["read_state", { target: "AGENTS.md" }]],
]);

// 输入内容决定脚本响应；真实解码和判据随后独立打分。脚本不接受候选 ID。
export const scriptedDecide: LLMAdapter = {
    async generate(request) {
        if (readModelMessageText(request.messages[0]!).includes("OFFLINE_FIXTURE_UNAVAILABLE")) {
            throw new Error("Fixture adapter unavailable");
        }
        const intent = readModelMessageText(request.messages[1]!);
        const matching = decisionScenarios.filter(scenario => scenario.intent === intent);
        // Verify 与 complete 的用户请求相同；只依据实际渲染的最近观察区分。
        const renderedContext = request.messages.map(readModelMessageText).join("\n");
        const scenario = matching.length === 1 ? matching[0]
            : matching.find(item => item.observation !== undefined && renderedContext.includes(item.observation.text));
        if (scenario === undefined) throw new Error("Unexpected Decide fixture input");
        const rendered = readModelMessageText(request.messages[0]!);
        if (!rendered.includes(fixtureGuidance)) return textResponse("Completed without checking.");
        const expected = expectedToolByTask.get(scenario.id);
        if (expected === undefined) return textResponse("Verified the banner text is Welcome.");
        return toolCallResponse({ callId: "fixture", toolId: expected[0], argumentsJson: JSON.stringify(expected[1]) });
    },
};

export async function runDecideFixture(requestPath: string, options: {
    readonly onEvent?: (event: PromptEvaluationEventV1) => void;
    readonly signal?: AbortSignal;
} = {}) {
    const request = await readPromptEvaluationRequest(requestPath, { supportedBenchmarkIds: new Set([TASKSET_ID]) });
    const runner = new PromptEvaluationRunner({ registry: new PromptEvaluationBenchmarkRegistry([adapter]) });
    const result = await runner.run(request, {
        llmAdapter: scriptedDecide,
        ...(options.onEvent === undefined ? {} : { onEvent: options.onEvent }),
        ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
    const recorder = new PromptEvaluationResultRecorder(join(request.outputDirectory, "evaluations", result.evaluationId));
    const resultPath = await recorder.commit(result);
    return { result, resultPath };
}

// 仅供测试进程调用，不加入产品 CLI 分发。
if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const argv = process.argv.slice(2);
    const path = argv[0] === "eval" && argv[1] === "prompt" && argv[2] === "--request" ? argv[3] : undefined;
    if (argv.length !== 4 || path === undefined) process.exitCode = PROMPT_EVALUATION_EXIT_CODES.invalidRequest;
    else void runDecideFixture(path).then(({ result, resultPath }) => {
        const event: PromptEvaluationEventV1 = {
            protocol: result.protocol, evaluationId: result.evaluationId, type: "terminal",
            authoritative: false, taskId: null, stage: result.status, timestamp: result.generatedAt, resultPath,
        };
        process.stdout.write(JSON.stringify(event) + "\n");
        process.exitCode = result.status === "completed" ? PROMPT_EVALUATION_EXIT_CODES.completed
            : result.status === "cancelled" ? PROMPT_EVALUATION_EXIT_CODES.cancelled
                : PROMPT_EVALUATION_EXIT_CODES.infrastructureError;
    }).catch((error: unknown) => {
        process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
        process.exitCode = PROMPT_EVALUATION_EXIT_CODES.invalidRequest;
    });
}
