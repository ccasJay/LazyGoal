import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChatGPTPlan, planErrorCode } from "../../apps/goal-server/src/chatgpt-plan";
import { createRuntimeComposition } from "../../apps/goal-server/src/runtime/index";
import { CHATGPT_PLAN_CONNECTION, readSettingsDocument } from "../../packages/config/src/index";
import { isExecutionAbortedError, ModelRequestFailure } from "../../packages/execution-control/src/index";
import { createOpenAIChatGPTPlanAdapter } from "../../packages/llm-adapters/src/index";
import type { LLMAdapter } from "../../packages/llm-core/src/index";
import { peakRssBytes } from "../benchmark.report";
import { verifyTargets, type SearchCase, type corpus } from "./file-search.cases";
import { grade, measure } from "./file-search.grade";

export const budget = { maxSteps: 20, timeoutMs: 180_000 };

export async function openPlan(modelId: string, env = process.env) {
    const document = await readSettingsDocument({ env }).catch(() => { throw new Error("Cannot read settings.json."); });
    const connection = document?.connections.find(item => item.chatGPTPlan && item.name === CHATGPT_PLAN_CONNECTION);
    const model = connection?.models.find(item => item.id === modelId);
    if (!model || model.tools === false) throw new Error("Choose a tool-capable model in the ChatGPT plan catalog.");
    const plan = new ChatGPTPlan(env, async () => { throw new Error("Catalog updates are disabled."); });
    const accessToken = async () => {
        try {
            return await plan.accessToken();
        } catch (error) {
            throw new ModelRequestFailure(planErrorCode(error));
        }
    };
    return {
        model,
        async checkAuthorization() { await accessToken(); },
        adapter: () => createOpenAIChatGPTPlanAdapter(modelId, accessToken),
        close: () => plan.close(),
    };
}

function replay(task: SearchCase): LLMAdapter {
    const calls = [
        { tool: "system_start_run_stage", input: { target: "Locate files", acceptanceCriteria: ["Verify the paths."] } },
        ...task.replay.flatMap(call => [{ tool: "system_find_tools", input: { query: call.tool } }, call]),
        { tool: "system_complete_run_stage", input: { summary: "Located the requested files." } },
    ];
    let index = 0;
    return {
        async generate() {
            const call = calls[index++];
            if (!call) {
                const text = JSON.stringify(task.targets.map(target => target.path));
                return { blocks: [{ index: 0, type: "text", format: "plain", text }] };
            }
            return { blocks: [{
                index: 0, type: "tool_call", callId: `call-${index}`, toolId: call.tool, argumentsJson: JSON.stringify(call.input),
            }] };
        },
    };
}

export async function execute(
    task: SearchCase,
    files: ReturnType<typeof corpus>,
    plan?: Awaited<ReturnType<typeof openPlan>>,
) {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-search-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    try {
        await mkdir(workspace);
        await mkdir(home);
        files.unpack(workspace);
        await verifyTargets(task, workspace);
        const runtime = await createRuntimeComposition({
            cwd: workspace,
            env: { HOME: home, LAZYGOAL_HOME: home },
            dataDirectory: join(root, "data"),
            adapter: plan ? plan.adapter() : replay(task),
            profile: {
                id: "file-search",
                systemPrompt: "You are LazyGoal, a goal-driven, resumable agent runtime.",
                instructions: [
                    "Locate files efficiently using the available read-only tools. Verify each submitted path with tool results.",
                    "Return only a JSON array of repository-relative file paths, with no prose, Markdown or line numbers.",
                ],
                toolIds: ["list_directory", "find_files", "search_code", "read_file"],
            },
        });
        try {
            const goalId = task.id;
            const signal = AbortSignal.timeout(budget.timeoutMs);
            const started = performance.now();
            const launch = await runtime.browserLauncher.launch({
                goalId, profileId: runtime.profile.id, intent: task.intent, maxSteps: budget.maxSteps,
                modelSelection: plan ? {
                    provider: "openai", name: CHATGPT_PLAN_CONNECTION, modelId: plan.model.id,
                    inputEstimator: { kind: "character-v1" }, contextWindowTokens: plan.model.contextWindowTokens,
                    maxOutputTokens: plan.model.maxOutputTokens, reasoning: plan.model.reasoning,
                } : runtime.defaultModelSelection,
            }, { signal }).catch(error => {
                if (!signal.aborted || !isExecutionAbortedError(error)) throw error;
                return undefined;
            });
            const elapsedMs = Math.round(performance.now() - started);
            const peak = peakRssBytes();
            const goal = await runtime.workspaceGoalStore.restore(goalId);
            if (!goal || (launch && !launch.ok)) throw new Error("Goal launch failed");
            const run = goal.state.run;
            const reason = run.stopReason?.kind === "execution_error" ? run.stopReason.code : run.stopReason?.kind;
            const trajectory = await runtime.readWorkspaceTrajectory({ goalId, runId: run.id });
            const search = measure(task, trajectory.committed, workspace);
            const answer = goal.state.messages.findLast(message =>
                message.runId === run.id && message.role === "assistant" && message.purpose === "answer");
            const metrics = await runtime.sessionMetricsService.read(goalId);
            const status = launch ? run.status : "timeout";
            const score = status === "completed" ? grade(task, answer?.content ?? "", search.unseen) : undefined;
            const requestFailed = reason === "MODEL_REQUEST_FAILED";
            const authCode = run.stopReason?.kind === "execution_error" && requestFailed
                && /^chatgpt_[a-z_]+$/.test(run.stopReason.message) ? run.stopReason.message : undefined;
            return {
                id: task.id,
                status: requestFailed ? "error" : score?.passed ? "passed" : "failed",
                score, search,
                evidence: {
                    runId: run.id, status, elapsedMs, peakRssBytes: peak, steps: run.stepCount,
                    reason: launch?.kind === "waiting" ? launch.waitingFor : authCode ?? reason,
                    usage: metrics && {
                        reportedCalls: metrics.reportedCalls, missingCalls: metrics.missingCalls,
                        inputTokens: metrics.inputTokens, outputTokens: metrics.outputTokens, coverage: metrics.coverage,
                    },
                },
            };
        } finally {
            await runtime.lifecycle.close();
        }
    } finally {
        await rm(root, { recursive: true, force: true });
    }
}
