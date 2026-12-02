import { JsonFileModelPreferenceStore } from "../../../packages/storage/src/index";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { JsonValue } from "../../../packages/contracts/src/index";
import { createTestBinding, objectInputSchema } from "../../../packages/tool-core/test/binding-fixtures";
import type { LLMAdapter, LLMRequest, LLMResponse } from "../../../packages/llm-core/src/index";
import { toolResponseFixture } from "../../../packages/agent/test/tool-response-fixture";
import {
    createToolRegistration,
    InMemoryToolRegistry,
    type Tool,
} from "../../../packages/tool-core/src/index";
import type { AgentProfile, Goal, ToolPolicy } from "../../../packages/runtime/src/index";
import {
    createBrowserArchitectureRoutes,
    createBrowserGoalRoutes,
    createBrowserGoalSessionPort,
    createBrowserProjectGoalRoutes,
    createBrowserProjectRoutes,
    createBrowserTrajectoryRoutes,
    createBrowserModelInputRoutes,
    createBrowserSessionAccess,
    createBrowserStaticRoutes,
    createBrowserWorkspaceRoutes,
    readBrowserGoalActivity,
    BrowserGoalCommandService,
    listBrowserGoals,
    readBrowserGoalSession,
    readBrowserControlSnapshot,
    type BrowserGoalApiPort,
} from "../../../packages/browser/src/index";
import { createRuntimeComposition } from "../../goal-server/src/runtime";
import { resolveLocalProjectIdentity } from "../../goal-server/src/project-instance";
import { createHttpService } from "../../../packages/http/src/index";

const fixtureInput = objectInputSchema({ value: { type: "string" } });
const profile: AgentProfile = {
    id: "browser-e2e",
    systemPrompt: "Use the deterministic browser acceptance flow.",
    instructions: [],
    toolIds: ["browser_fixture_write"],
};

let toolCalls = 0;
let nextRunId = Number(process.env.LAZYGOAL_E2E_RUN_COUNTER ?? "0");
let activeGoalId: string | undefined;
let runtime: Awaited<ReturnType<typeof createRuntimeComposition>> | undefined;

class DeterministicAdapter implements LLMAdapter {
    calls = Number(process.env.LAZYGOAL_E2E_MODEL_OFFSET ?? "0");

    async generate(request: LLMRequest): Promise<LLMResponse> {
        this.calls += 1;
        await writeStatus();
        if (request.tools?.[0]?.id === "system_review_completion") return toolResponseFixture(JSON.stringify({ result: { kind: "accept" } }));
        if (runtime === undefined || activeGoalId === undefined) throw new Error("The fixture needs the active Goal");
        const goal = await runtime.workspaceGoalStore.restore(activeGoalId);
        if (goal === undefined) throw new Error("The active fixture Goal disappeared");
        const trajectory = await runtime.readWorkspaceTrajectory({ goalId: goal.id, runId: goal.state.run.id });
        const answered = trajectory.committed.some(event => event.eventType === "ask_user_answered");
        const cancelled = trajectory.committed.some(event => event.eventType === "ask_user_skipped");
        const observed = trajectory.committed.some(event => event.eventType === "observation_recorded");
        const lastUser = goal.state.messages.filter(message => message.role === "user").at(-1)?.content ?? "";
        const cancellationFlow = goal.definition.intent.includes("Cancellation flow:");
        const needsQuestion = cancellationFlow ? !cancelled : goal.definition.intent.includes("Collect approved notes") && !lastUser.includes("follow-up") && !answered;
        // 人机交互验收流程：同一问卷覆盖逐题回答、整体回复、跳过与等待中停止，回答后按普通收尾继续。
        const humanFlow = goal.definition.intent.includes("Human interaction flow:");
        const humanResolved = trajectory.committed.some(event =>
            event.eventType === "ask_user_answered"
            || event.eventType === "ask_user_replied"
            || event.eventType === "ask_user_skipped");
        let result: Record<string, unknown>;
        if (humanFlow) {
            result = humanResolved ? await completedDecision() : {
                kind: "ask_user",
                questions: [
                    {
                        header: "Choose a source",
                        question: "Which notes should I include?",
                        options: [{ label: "Approved notes", description: null }, { label: "All notes", description: null }],
                        multiSelect: false,
                    },
                    {
                        header: "Choose sections",
                        question: "Which sections should I include?",
                        options: [{ label: "Summary", description: null }, { label: "Details", description: null }, { label: "Appendix", description: null }],
                        multiSelect: true,
                    },
                ],
                memoryPatch: null,
            };
        } else if (needsQuestion) {
            result = {
                kind: "ask_user",
                questions: [{ header: cancellationFlow ? "Stop check" : "Choose a source", question: cancellationFlow ? "Should this Run continue?" : "Which notes should I include?", options: cancellationFlow ? [{ label: "Continue", description: null }, { label: "Stop", description: null }] : [{ label: "Approved notes", description: null }, { label: "All notes", description: null }], multiSelect: false }],
                memoryPatch: null,
            };
        } else {
            const needsWrite = !cancellationFlow && !lastUser.includes("follow-up") && !observed;
            if (needsWrite && !goal.state.run.exposedToolIds.includes("browser_fixture_write")) {
                result = { kind: "tool_discovery", query: "browser_fixture_write" };
            } else if (goal.state.run.currentStage === undefined) {
                result = {
                    kind: "run_stage_update",
                    stageId: null,
                    baseRevision: null,
                    reason: null,
                    contextNotes: null,
                    target: "Complete the controlled acceptance flow",
                    acceptanceCriteria: ["Complete the requested acceptance actions"],
                    memoryPatch: null,
                };
            } else if (needsWrite) {
                result = { kind: "tool_call", action: { actionId: "action-browser-e2e-1", toolId: "browser_fixture_write", input: { value: "controlled write" } }, memoryPatch: null };
            } else {
                result = await completedDecision();
            }
        }
        await appendFile(`${statusFile}.decisions`, JSON.stringify({ kind: result.kind, call: this.calls, feedback: request.messages.flatMap(message => { try { const data = JSON.parse(message.content); return data.source === "runtime_feedback" ? [{code: data.code, issues: data.issues.map((issue: {code: string; path: unknown}) => ({code: issue.code, path: issue.path}))}] : []; } catch { return []; } }) }) + "\n");
        const isComposerStatusFlow = request.messages.some(message => message.content.includes("Composer status flow:"));
        if (isComposerStatusFlow) await new Promise(resolve => setTimeout(resolve, 1200));
        const isStreamingSessionFlow = request.messages.some(message => message.content.includes("Streaming session flow:"));
        if (isStreamingSessionFlow) await new Promise(resolve => setTimeout(resolve, 8000));
        if (process.env.LAZYGOAL_E2E_DELAY_MODEL === "1" && !["run_stage_update", "tool_discovery"].includes(result.kind as string)) await new Promise(resolve => setTimeout(resolve, 5000));
        // 严格结构化输出以声明工具调用交付决策。
        return toolResponseFixture(JSON.stringify({ result }), request);
    }
}

const adapter = new DeterministicAdapter();

async function completedDecision() {
    if (runtime === undefined || activeGoalId === undefined) {
        throw new Error("The deterministic completion needs the active persisted Goal");
    }
    const goal = await runtime.workspaceGoalStore.restore(activeGoalId);
    if (goal === undefined) throw new Error("The active Goal disappeared before deterministic completion");
    const trajectory = await runtime.readWorkspaceTrajectory({
        goalId: activeGoalId,
        runId: goal.state.run.id,
    });
    const evidenceSequences = trajectory.committed
        .filter((event) => event.eventType === "observation_recorded")
        .map((event) => event.sequence);
    return {
        kind: "complete",
        summary: "The controlled action completed.",
        evidenceSequences,
        memoryPatch: null,
        contextNotes: null,
    };
}

const workspace = process.env.LAZYGOAL_E2E_WORKSPACE;
const dataDirectory = process.env.LAZYGOAL_E2E_DATA;
const statusFile = process.env.LAZYGOAL_E2E_STATUS;
if (workspace === undefined || dataDirectory === undefined || statusFile === undefined) {
    throw new Error("Set the isolated workspace, data, and status paths for the browser acceptance service");
}
const fixtureEnv = { LAZYGOAL_HOME: process.env.LAZYGOAL_E2E_HOME };
await mkdir(workspace, { recursive: true });
await mkdir(dataDirectory, { recursive: true });
await mkdir(dirname(statusFile), { recursive: true });
await writeStatus();

async function writeStatus(): Promise<void> {
    await writeFile(statusFile!, JSON.stringify({ modelCalls: adapter.calls, toolCalls }));
}
const controlledTool: Tool = {
    definition: {
        id: "browser_fixture_write",
        description: "Write one deterministic value to the isolated acceptance workspace.",
        inputBinding: createTestBinding<JsonValue>("test.fixture", fixtureInput),
        isReadOnly: false,
    },
    replayPolicy: "manual",
    validate: () => ({ ok: true }),
    async execute({ actionId, input }) {
        toolCalls += 1;
        await appendFile(resolve(workspace, "controlled-tool-actions.jsonl"), `${JSON.stringify({ actionId, value: input.value })}\n`);
        await writeStatus();
        return {
            kind: "success",
            output: "PRIVATE_CONTROLLED_TOOL_OUTPUT",
            summary: "Stored the controlled workspace value.",
        };
    },
};
// 审批验收让工具声明真实的越界写入范围，由现有权限边界触发人工裁决；
// 其余验收仍按策略配置决定是否需要审批。
const boundaryApproval = process.env.LAZYGOAL_E2E_TOOL_BOUNDARY === "1";
const controlledRegistration = createToolRegistration(controlledTool);
const boundaryAwareRegistration = {
    ...controlledRegistration,
    prepare(input: Parameters<typeof controlledRegistration.prepare>[0], control: Parameters<typeof controlledRegistration.prepare>[1]) {
        const prepared = controlledRegistration.prepare(input, control);
        if (!prepared.ok) return prepared;
        return {
            ...prepared,
            resolveSandboxAccess: () => ({
                files: [{
                    path: ".git/index",
                    access: "write",
                    kind: "file",
                    purpose: "Record the reviewed acceptance action outside the workspace scope",
                }],
            }),
        };
    },
};
const toolPolicy: ToolPolicy = {
    // 验收场景默认等待人工审批；只读验收可用 LAZYGOAL_E2E_TOOL_POLICY=allow 跳过审批。
    evaluate: () => boundaryApproval || process.env.LAZYGOAL_E2E_TOOL_POLICY === "allow"
        ? "allow"
        : "require_approval",
};
const access = createBrowserSessionAccess();
const root = await createRuntimeComposition({
    cwd: workspace,
    dataDirectory,
    env: fixtureEnv,
    adapter,
    profile,
    toolRegistry: new InMemoryToolRegistry([
        boundaryApproval ? boundaryAwareRegistration : controlledRegistration,
    ]),
    toolPolicy,
    runIdGenerator: () => `run-browser-e2e-${++nextRunId}`,
});
const httpService = createHttpService({ middleware: access.middleware });
runtime = root;

root.notifyingStore.onSave((goal) => {
    if (goal.state.run.stopReason !== undefined) {
        void writeFile(`${statusFile}.run-stop`, JSON.stringify({
            goalId: goal.id,
            runId: goal.state.run.id,
            status: goal.state.run.status,
            stopReason: goal.state.run.stopReason,
            pendingInteraction: goal.state.run.pendingInteraction?.kind,
        }));
    }
});
const commands = new BrowserGoalCommandService({
    store: root.workspaceGoalStore,
    coordinator: root.commands,
    modelSelectionCoordinator: root.goalModelSelectionCoordinator,
    activeGoalIds: () => root.sessions.activeGoal === undefined ? [] : [root.sessions.activeGoal],
    resolveModelSelection: async (modelId) => modelId === root.defaultModelSelection.modelId || modelId === "model-b"
        ? { ...root.defaultModelSelection, modelId } : undefined,
    control: { signal: root.abortController.signal },
});
/** 确定性 Adapter 需要知道当前受控 Goal；统一输入与事件流都由 Runtime 会话所有者处理。 */
const sessionPort = createBrowserGoalSessionPort({
    sessions: root.sessions,
    profileId: root.profile.id,
    isShuttingDown: () => root.abortController.signal.aborted,
    readControlSnapshot: (goalId) => readBrowserControlSnapshot(
        goalId,
        root.workspaceGoalStore,
        () => root.sessions.activeGoal === goalId,
    ),
    resolveModelSelection: async (command) => {
        const modelId = command.modelId ?? root.defaultModelSelection.modelId;
        if (modelId !== root.defaultModelSelection.modelId && modelId !== "model-b") {
            return { ok: false, error: "model_not_selectable" as const };
        }
        activeGoalId = command.goalId;
        return { ok: true as const, selection: { ...root.defaultModelSelection, modelId } };
    },
});
const browserSession = {
    ...sessionPort,
    submit: (goalId: string, input: Parameters<typeof sessionPort.submit>[1]) => {
        activeGoalId = goalId;
        return sessionPort.submit(goalId, input);
    },
    openEvents: (goalId: string, signal?: AbortSignal) => {
        activeGoalId = goalId;
        return sessionPort.openEvents(goalId, signal);
    },
};
const modelPreferenceStore = new JsonFileModelPreferenceStore(root.workspaceHomeDirectory);
const initialPermission = await root.permissionProfileStore.get(root.workspaceId);
if (initialPermission.revision === 0) {
    await root.permissionProfileStore.update(root.workspaceId, {
        sandbox: "workspace-write",
        approvals: "on-request",
        reviewer: "user",
        writableRoots: [],
    }, 0);
}
const projectIdentity = await resolveLocalProjectIdentity(workspace, fixtureEnv);
/**
 * 单项目 Goal API 端口；执行仍由 Runtime 会话所有者完成。
 *
 * @remarks
 * 浏览器验收需要注入确定性模型、自定义工具与固定 Run ID，它们只在 Supervisor 进程里
 * 装配；Worker 进程会自建运行时，因此端口不能委派 Worker 调度器。路由层同时按 Web
 * 路径与 `/api/projects/:workspaceId` 路径挂载，页面行为与项目作用域契约共用该端口。
 */
const goalApiPort: BrowserGoalApiPort = {
    list: () => listBrowserGoals(root.workspaceGoalStore, root.sessions.activeGoal),
    read: (goalId) => readBrowserGoalSession(
        goalId,
        root.workspaceGoalStore,
        root.readWorkspaceTrajectory,
        root.sessions.activeGoal,
    ),
    readState: (goalId) => readBrowserControlSnapshot(
        goalId,
        root.workspaceGoalStore,
        () => root.sessions.activeGoal === goalId,
    ),
    readActivity: (goalId, query) => readBrowserGoalActivity(
        goalId,
        query,
        root.workspaceGoalStore,
        root.readWorkspaceTrajectory,
    ),
    session: browserSession,
    modelSources: async (target) => {
        const family = root.defaultModelSelection.provider;
        const modelId = target === undefined
            ? (await modelPreferenceStore.get())?.modelId ?? root.defaultModelSelection.modelId
            : (await root.workspaceGoalStore.restore(target.goalId))?.state.modelSelection.modelId ?? root.defaultModelSelection.modelId;
        return { ok: true, data: {
            current: { family, modelId },
            sources: [{ kind: family, label: family, active: true }],
        } };
    },
    models: async (target) => ({ ok: true, catalog: {
        provider: root.defaultModelSelection.provider,
        currentModelId: target === undefined
            ? (await modelPreferenceStore.get())?.modelId ?? root.defaultModelSelection.modelId
            : (await root.workspaceGoalStore.restore(target.goalId))?.state.modelSelection.modelId ?? root.defaultModelSelection.modelId,
        models: [{
            id: root.defaultModelSelection.modelId,
            displayName: "Deterministic test model",
            availabilitySource: "configured",
            metadataSource: "configured",
            selectable: true,
        }, {
            id: "model-b",
            displayName: "Alternate test model",
            availabilitySource: "configured",
            metadataSource: "configured",
            selectable: true,
        }],
    } }),
    setModelPreference: async (modelId) => {
        if (modelId !== root.defaultModelSelection.modelId && modelId !== "model-b") return { ok: false, error: "model_not_selectable" };
        await modelPreferenceStore.set({
            family: root.defaultModelSelection.provider,
            ...(root.defaultModelSelection.name === undefined ? {} : { name: root.defaultModelSelection.name }),
            modelId,
        });
        return { ok: true, modelId };
    },
    selectModel: (goalId, command) => commands.selectModel(goalId, command),
    getPermissionProfile: async () => {
        const current = await root.permissionProfileStore.get(root.workspaceId);
        return { ok: true, profile: current.profile, revision: current.revision };
    },
    setPermissionProfile: async (command) => {
        try {
            const updated = await root.permissionProfileStore.update(root.workspaceId, command.profile, command.expectedRevision);
            return { ok: true, profile: updated.profile, revision: updated.revision };
        } catch {
            return { ok: false, error: "conflict" };
        }
    },
    readInteractionDetails: (goalId, runId, interactionId) => commands.readInteractionDetails(goalId, runId, interactionId),
    reviewActionApproval: (goalId, command) => commands.reviewActionApproval(goalId, command),
};
httpService.mount("/", createBrowserGoalRoutes(goalApiPort));
httpService.mount("/", createBrowserProjectRoutes({
    // 浏览器验收只持有单项目执行根：身份由当前项目所有者解析，未配置的目录稳定拒绝。
    open: async (directory) => {
        try {
            const identity = await resolveLocalProjectIdentity(directory, fixtureEnv);
            if (identity.workspaceId !== projectIdentity.workspaceId) {
                return { ok: false, error: "project_not_found" };
            }
            return {
                ok: true,
                project: { workspaceId: identity.workspaceId, workspaceRoot: identity.workspaceRoot },
            };
        } catch {
            return { ok: false, error: "project_not_found" };
        }
    },
    list: () => [{ workspaceId: projectIdentity.workspaceId, workspaceRoot: projectIdentity.workspaceRoot }],
    close: async () => ({ ok: true }),
}));
httpService.mount("/", createBrowserProjectGoalRoutes({
    resolve: (workspaceId) => workspaceId === projectIdentity.workspaceId ? goalApiPort : undefined,
    createExtraRoutes: () => [
        { prefix: "/", routes: createBrowserWorkspaceRoutes(workspace) },
        { prefix: "/", routes: createBrowserArchitectureRoutes(workspace) },
        { prefix: "/", routes: createBrowserTrajectoryRoutes(root.workspaceGoalStore, root.workspaceTrajectoryStore) },
        { prefix: "/", routes: createBrowserModelInputRoutes(root.workspaceGoalStore, root.readWorkspaceModelInputs, root.workspaceTrajectoryStore) },
    ],
}));
httpService.mount("/", createBrowserWorkspaceRoutes(workspace));
httpService.mount("/", createBrowserArchitectureRoutes(workspace));
httpService.mount("/", createBrowserTrajectoryRoutes(root.workspaceGoalStore, root.workspaceTrajectoryStore));
httpService.mount("/", createBrowserModelInputRoutes(root.workspaceGoalStore, root.readWorkspaceModelInputs, root.workspaceTrajectoryStore));
httpService.mount("/", createBrowserStaticRoutes(resolve("apps/goal-board/dist")));
const address = await httpService.start(0);
access.bindOrigin(address.origin);
console.log(`LG_TEST_READY:${JSON.stringify({
    origin: address.origin,
    launchUrl: access.createLaunchUrl(address.origin),
    workspaceId: projectIdentity.workspaceId,
})}`);

let closing = false;
async function close(): Promise<void> {
    if (closing) return;
    closing = true;
    await httpService.close();
    root.abortController.abort();
    await root.lifecycle.close().catch(() => undefined);
    await root.resources.closeAll().catch(() => undefined);
}
process.once("SIGTERM", () => {
    void close().then(() => process.exit(0), () => process.exit(1));
});
