import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

import { isSettingsReasoningEffort, readSettingsDocument, resolveSelectionConfig } from "../../../packages/config/src/index";
import { acceptsEndpointOverride, createDefaultProviderRegistry, resolveOpenAICompatibleReasoningEfforts } from "../../../packages/llm-adapters/src/index";
import { DEFAULT_PERMISSION_PROFILE } from "../../../packages/permission/src/index";
import { ExecutionBudgetExhaustedError, latestCheckStatus, readGoalVerification, resolveAuthorizedToolDefinitions, resolveWaitingFor, type GoalModelSelection, type RunState } from "../../../packages/runtime/src/index";
import { headlessAgentEvidence } from "./headless-agent";
import { observeHeadlessAdapter, writeTrialDiagnostics } from "./headless-diagnostics";
import type { ModelContextObservation } from "../../../packages/model-call/src/index";
import { createRuntimeComposition, type RuntimeComposition } from "./runtime";

import outcomes from "./headless-outcomes.json" with { type: "json" };

type Status = keyof typeof outcomes;
type Stop = "timeout" | "cancelled";
class InvalidInput extends Error {}

function stopReason(signal: AbortSignal): Stop {
    return signal.reason instanceof ExecutionBudgetExhaustedError ? "timeout" : "cancelled";
}

function budget(value?: string): number | undefined {
    if (value === undefined) return undefined;
    if (!/^[1-9]\d*$/.test(value) || Number(value) > 2_147_483_647) throw new InvalidInput();
    return Number(value);
}

function parse(argv: readonly string[]) {
    const parsed = (() => {
        try {
            return parseArgs({
                args: [...argv], tokens: true, options: {
                    headless: { type: "boolean" }, "reasoning-effort": { type: "string" },
                    workspace: { type: "string" }, model: { type: "string" },
                    "max-requests": { type: "string" }, "max-steps": { type: "string" }, "timeout-ms": { type: "string" }, "output-dir": { type: "string" },
                },
            });
        } catch {
            throw new InvalidInput();
        }
    })();
    const { values, tokens } = parsed;
    const { workspace, model, "output-dir": output } = values;
    const effort = values["reasoning-effort"];
    if (effort !== undefined && !isSettingsReasoningEffort(effort)) throw new InvalidInput();
    if (!values.headless || tokens.length !== Object.keys(values).length || !workspace || !isAbsolute(workspace)
        || !output || !isAbsolute(output) || !model || !/^[\w][\w./:+-]{0,190}$/.test(model)) throw new InvalidInput();
    return { workspace: resolve(workspace), model, effort, output: resolve(output),
        maxRequests: budget(values["max-requests"]),
        maxSteps: budget(values["max-steps"]), timeoutMs: budget(values["timeout-ms"]) } as const;
}

function contains(root: string, path: string): boolean {
    const delta = relative(root, path);
    return delta !== ".." && !delta.startsWith(".." + sep) && !isAbsolute(delta);
}

async function settings(
    home: string | undefined, modelId: string, workspace: string,
    effort: GoalModelSelection["reasoningEffort"],
) {
    if (!home || !isAbsolute(home)) throw new InvalidInput();
    const file = await realpath(join(home, "settings.json")).catch(() => { throw new InvalidInput(); });
    if (contains(workspace, file)) throw new InvalidInput();
    const providers = createDefaultProviderRegistry();
    const doc = await readSettingsDocument({
        settingsFile: file, env: { LAZYGOAL_HOME: home },
        knownProviderFamilies: providers.ids(), acceptsEndpointOverride,
    }).catch(() => { throw new InvalidInput(); });
    const selection = doc?.selection;
    if (!doc || !selection || selection.model !== modelId) throw new InvalidInput();
    const connection = doc.connections.find(c => c.name === selection.name && c.family === selection.family);
    const model = connection?.models.find(m => m.id === modelId);
    if (!connection || connection.chatGPTPlan || !model || model.tools === false) throw new InvalidInput();
    const provider = providers.require(selection.family);
    const config = { ...resolveSelectionConfig(doc, selection), provider: provider.id };
    const reasoningEfforts = provider.id === "openai-compatible"
        ? resolveOpenAICompatibleReasoningEfforts(config) : config.reasoningEfforts;
    if (effort !== undefined && !reasoningEfforts?.includes(effort)) throw new InvalidInput();
    const adapter = provider.createAdapter(config);
    const modelSelection: GoalModelSelection = {
        provider: provider.id, name: connection.name, modelId,
        ...(reasoningEfforts === undefined ? {} : { reasoningEfforts }),
        ...(effort === undefined ? {} : { reasoningEffort: effort }),
        contextWindowTokens: model.contextWindowTokens, maxOutputTokens: model.maxOutputTokens,
        reasoning: model.reasoning, vision: model.vision, supportsRequiredToolChoice: model.supportsRequiredToolChoice,
        inputEstimator: { kind: "character-v1" },
    };
    const context = doc.context && {
        ...(doc.context.epochLimitTokens !== undefined ? { epochLimitTokens: doc.context.epochLimitTokens } : {}),
        ...(doc.context.compactThresholdPercent !== undefined ? { compactThresholdPercent: doc.context.compactThresholdPercent } : {}),
    };
    return { adapter, modelSelection, context };
}

async function readTask(signal: AbortSignal): Promise<string> {
    const abort = () => process.stdin.destroy();
    signal.throwIfAborted();
    signal.addEventListener("abort", abort, { once: true });
    try {
        const chunks: Buffer[] = [];
        let bytes = 0;
        for await (const chunk of process.stdin) {
            bytes += chunk.length;
            if (bytes > 1_048_576) throw new InvalidInput();
            chunks.push(chunk);
        }
        const task = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
        if (!task.trim()) throw new InvalidInput();
        return task;
    } catch {
        throw new InvalidInput();
    } finally {
        signal.removeEventListener("abort", abort);
    }
}

function finalizationReport(run: RunState): Record<string, unknown> {
    const finalization = run.finalization;
    if (finalization === undefined) return {};
    return {
        deliveryStatus: finalization.deliveryStatus,
        finalization: {
            status: finalization.status,
            terminationReason: finalization.terminationReason,
            deliveryStatus: finalization.deliveryStatus,
            ...(finalization.stopCode === undefined ? {} : { stopCode: finalization.stopCode }),
            deliverablesCount: finalization.deliverables.length,
            evidenceCount: finalization.evidence.length,
            unmetCount: finalization.unmetConditions.length,
            ...(finalization.failure === undefined ? {} : { recentFailure: { code: finalization.failure.code } }),
            recovery: {
                modelStageRetryable: finalization.recovery.modelStageRetryable,
                unknownActionOutcome: finalization.recovery.unknownActionOutcome,
            },
        },
    };
}

function outcome(run: RunState): { status: Status; reason: string } {
    if (run.status === "waiting") return { status: "waiting", reason: resolveWaitingFor(run) };
    if (run.status === "completed" || run.status === "cancelled") return { status: run.status, reason: run.status };
    if (run.status !== "failed") return { status: "environment_error", reason: "not_settled" };
    const stop = run.stopReason;
    if (stop?.kind === "max_steps_exceeded") return { status: "step_limit", reason: stop.kind };
    if (stop?.kind === "max_model_requests_exceeded") return { status: "request_limit", reason: "request_limit" };
    if (stop?.kind === "time_limit_exceeded") return { status: "timeout", reason: "timeout" };
    if (stop?.kind === "execution_error" && stop.code === "MODEL_REQUEST_FAILED") {
        return { status: /\bHTTP (401|403)\b/.test(stop.message) ? "authentication" : "model_error", reason: stop.code };
    }
    return { status: "failed", reason: stop?.code ?? "failed" };
}

async function execute(runtime: RuntimeComposition, task: string, model: GoalModelSelection,
    budget: ReturnType<typeof parse>,
    signal: AbortSignal, output: string, observations: readonly ModelContextObservation[]) {
    const goalId = randomUUID();
    const launch = await runtime.launcher.launch({
        goalId, intent: task, modelSelection: model,
        ...(budget.maxSteps === undefined ? {} : { maxSteps: budget.maxSteps }),
        ...(budget.maxRequests === undefined ? {} : { maxModelRequests: budget.maxRequests }),
        ...(budget.timeoutMs === undefined ? {} : { timeoutMs: budget.timeoutMs }),
    }, { signal }).catch(error => {
        if (!signal.aborted) throw error;
        return undefined;
    });
    if (launch && !launch.ok) throw new Error("Launch rejected");
    let goal = await runtime.workspaceGoalStore.restore(goalId);
    if (!goal) {
        if (signal.aborted) return { status: stopReason(signal), reason: "before_start" };
        throw new Error("No snapshot");
    }
    const ref = { goalId, runId: goal.state.run.id };
    if (signal.aborted && ["running", "waiting"].includes(goal.state.run.status)) {
        const interrupted = await runtime.commands.interrupt(ref, randomUUID());
        goal = await runtime.workspaceGoalStore.restore(goalId);
        if (!interrupted.ok || goal?.state.run.status !== "cancelled") throw new Error("Interrupt not settled");
    }
    const run = goal.state.run;
    const result = signal.aborted && run.status === "cancelled"
        ? { status: stopReason(signal), reason: stopReason(signal) } : outcome(run);
    const metrics = await runtime.sessionMetricsService.read(goalId).catch(() => undefined);
    const events = (await runtime.readWorkspaceTrajectory(ref)).committed;
    await writeFile(join(output, "trajectory.jsonl"), events.map(event => JSON.stringify(event) + "\n").join(""),
        { flag: "wx", mode: 0o600 });
    const [records, coverage, modelInputs] = await Promise.allSettled([
        runtime.metricsStore.read(ref),
        runtime.metricsStore.readCoverage(goalId),
        runtime.readWorkspaceModelInputs(ref.goalId, ref.runId),
    ]);
    await writeTrialDiagnostics({
        outputDir: output, ...ref, observations, events,
        modelCalls: records.status !== "fulfilled" || coverage.status !== "fulfilled"
            ? null : {
                records: records.value, gaps: coverage.value?.gaps ?? [],
                ...(modelInputs.status === "fulfilled" ? { modelInputs: modelInputs.value } : {}),
            },
    });
    const report = await readGoalVerification(goal, runtime.workspaceTrajectoryStore,
        async () => ({ ok: true, root: budget.workspace }), signal);
    const checks = report.requirements.map(requirement => requirement.status);
    const requestedTests = checks.length === 0 ? "not_requested"
        : checks.includes("failed") ? "failed"
        : checks.includes("unverified") ? "unverified" : "passed";
    return {
        verification: { lastCheck: latestCheckStatus(events), requestedTests },
        ...(report.criteria ? { acceptance: report.criteria.map(({ source, status, sequence }) => ({
            source, status, ...(sequence === undefined ? {} : { sequence }),
        })) } : {}),
        ...result, ...ref, ...finalizationReport(run), runStatus: run.status, steps: run.stepCount,
        decisionEvidence: {
            committed: events.filter(event => event.eventType === "decision_received").length,
            repairFeedback: events.filter(event => event.eventType === "model_repair_feedback_recorded").length,
        },
        headlessAgent: headlessAgentEvidence(goal.definition.profile,
            resolveAuthorizedToolDefinitions(goal, runtime.toolRegistry).map(({ id }) => id)),
        toolCalls: events.filter(event => event.eventType === "tool_started").length,
        usage: metrics ? {
            coverage: metrics.coverage, reportedCalls: metrics.reportedCalls, missingCalls: metrics.missingCalls,
            inputTokens: metrics.inputTokens, outputTokens: metrics.outputTokens,
            reasoningTokens: metrics.reasoningTokens, nonReasoningOutputTokens: metrics.nonReasoningOutputTokens,
            totalGenerationTokens: metrics.totalGenerationTokens, totalTokens: metrics.totalTokens,
            cachedInputTokens: metrics.cachedInputTokens, cacheMeasuredCalls: metrics.cacheMeasuredCalls,
        } : null,
    };
}

/**
 * 执行单个 Goal，写出受限摘要和完整的本地已提交轨迹。仅由独占 stdin、信号和进程环境的 CLI 调用。
 *
 * @param argv - 不含 run 的命令参数。
 * @param env - 启动环境；LAZYGOAL_HOME 指向提供商配置，不传给执行工具。
 * @param writeOutput - 写出一条 JSON 摘要。
 * @param writeError - 写出不含原始载荷的诊断。
 * @returns 可区分运行终态的退出码，不表示任务得分。
 *
 * @example
 * ```ts
 * const code = await runHeadless(process.argv.slice(3), process.env, console.log, console.error);
 * ```
 */
export async function runHeadless(argv: readonly string[], env: NodeJS.ProcessEnv,
    writeOutput: (text: string) => void, writeError: (text: string) => void): Promise<number> {
    const started = performance.now();
    const controller = new AbortController();
    const stop = () => controller.abort("cancelled");
    let timer: NodeJS.Timeout | undefined;
    let output: string | undefined;
    let root: string | undefined;
    let runtime: RuntimeComposition | undefined;
    let modelAdapter: ReturnType<typeof observeHeadlessAdapter> | undefined;
    const observations: ModelContextObservation[] = [];
    let result: { status: Status; reason: string } = { status: "environment_error", reason: "setup_failed" };
    const originalEnv = process.env;
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    try {
        const options = parse(argv);
        if (options.timeoutMs !== undefined) {
            timer = setTimeout(() => controller.abort(new ExecutionBudgetExhaustedError("time_limit_exceeded")), options.timeoutMs);
        }
        const workspace = await realpath(options.workspace).catch(() => { throw new InvalidInput(); });
        const parent = await realpath(dirname(options.output)).catch(() => { throw new InvalidInput(); });
        if (!(await stat(workspace)).isDirectory() || contains(workspace, parent) || contains(workspace, options.output)) {
            throw new InvalidInput();
        }
        const model = await settings(env.LAZYGOAL_HOME, options.model, workspace, options.effort);
        const task = await readTask(controller.signal);
        const directory = join(parent, basename(options.output));
        await mkdir(directory, { mode: 0o700 });
        output = directory;
        root = await mkdtemp(join(parent, ".lazygoal-trial-"));
        const home = join(root, "home");
        const tmp = join(root, "tmp");
        await Promise.all([home, tmp].map(path => mkdir(path, { mode: 0o700 })));
        // Bash 可能继承真实进程环境；工具只能看到本次运行可用的路径和语言。
        process.env = {
            HOME: home, LAZYGOAL_HOME: home, TMPDIR: tmp, PATH: env.PATH ?? "/usr/bin:/bin",
            LANG: env.LANG ?? "C.UTF-8", ...(env.LAZYGOAL_RG_PATH ? { LAZYGOAL_RG_PATH: env.LAZYGOAL_RG_PATH } : {}),
        };
        const observed = observeHeadlessAdapter(model.adapter);
        modelAdapter = observed;
        runtime = await createRuntimeComposition({
            cwd: workspace, dataDirectory: join(root, "data"), env: process.env,
            adapter: modelAdapter.adapter, agentScope: "headless", ...(model.context ? { contextConfig: model.context } : {}),
            onModelContextObservation: (observation) => { observations.push(observation); },
        });
        // 每次调用都使用新建的临时工作区状态。越界动作以失败观察返回，供模型选择其他操作。
        await runtime.commands.setPermissionProfile({ ...DEFAULT_PERMISSION_PROFILE, approvals: "never" }, 0);
        const run = await execute(runtime, task, model.modelSelection, { ...options, workspace }, controller.signal, output, observations);
        result = Object.assign(run, {
            model: options.model, provider: model.modelSelection.provider,
            reasoningEffort: model.modelSelection.reasoningEffort ?? "provider-default",
            profile: runtime.agentDefinition.id, maxSteps: options.maxSteps, timeoutMs: options.timeoutMs,
        });
    } catch (error) {
        if (controller.signal.aborted && !runtime) result = { status: stopReason(controller.signal), reason: "before_start" };
        else if (error instanceof InvalidInput) result = { status: "invalid_input", reason: "invalid_input" };
        else result = { status: "environment_error", reason: runtime ? "runtime_error" : "setup_failed" };
    } finally {
        clearTimeout(timer);
        try {
            await runtime?.lifecycle.close();
            if (root) await rm(root, { recursive: true, force: true });
        } catch {
            result = { ...result, status: "environment_error", reason: "cleanup_failed" };
        }
        process.env = originalEnv;
        process.off("SIGTERM", stop);
        process.off("SIGINT", stop);
    }
    const modelDiagnostics = modelAdapter === undefined ? {} : { modelAdapter: modelAdapter.snapshot() };
    const elapsedMs = Math.round(performance.now() - started);
    if (output) {
        try {
            await writeFile(join(output, "result.json"), JSON.stringify({ ...result, ...modelDiagnostics, elapsedMs }) + "\n",
                { flag: "wx", mode: 0o600 });
        } catch {
            result = { ...result, status: "environment_error", reason: "output_failed" };
        }
    }
    if (result.status !== "completed") writeError("Headless run: " + result.reason);
    writeOutput(JSON.stringify({ ...result, ...modelDiagnostics, elapsedMs }));
    return outcomes[result.status].exitCode;
}
