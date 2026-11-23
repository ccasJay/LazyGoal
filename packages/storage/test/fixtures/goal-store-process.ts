import { JsonFileGoalStore } from "../../src/index";
import { Runner, createStepExecutor } from "../../../runtime/src/index";
import { type BoundTool, type ToolRegistration } from "../../../tool-core/src/index";
import { createTestBinding, objectInputSchema, openObjectSchema, sandboxCommandSchema } from "../../../tool-core/test/binding-fixtures";
import type {
    Goal,
    GoalStore,
    StepExecutionInput,
    StepExecutor,
} from "../../../runtime/src/index";
import {
    READ_FILE_TOOL_ID,
    ReadFileTool,
    type ReadFileInput,
} from "../../../tools/src/index";
import { InMemoryTrajectoryStore, committedToolEvidenceSequence, trajectoryStoreFor } from "../../../runtime/test/current-fixtures";
import { createTestToolRegistration } from "../../../tool-core/test/helpers";

const [
    mode,
    directory,
    goalId,
    serializedGoal,
    runId,
    workspaceRoot,
    authorizedActionId,
] = process.argv.slice(2);

async function main(): Promise<void> {
    if (mode === "save") {
        if (directory === undefined || serializedGoal === undefined) {
            throw new Error("save requires directory and serialized Goal");
        }

        await new JsonFileGoalStore(directory).save(JSON.parse(serializedGoal));
        return;
    }

    if (mode === "restore") {
        if (directory === undefined || goalId === undefined) {
            throw new Error("restore requires directory and goalId");
        }

        const goal = await new JsonFileGoalStore(directory).restore(goalId);
        process.stdout.write(JSON.stringify(goal ?? null));
        return;
    }

    if (mode === "run-safe-replay") {
        if (
            directory === undefined
            || goalId === undefined
            || runId === undefined
            || workspaceRoot === undefined
        ) {
            throw new Error(
                "run-safe-replay requires directory, goalId, runId, and workspaceRoot",
            );
        }

        const tool = new ReadFileTool(workspaceRoot);
        const baseRegistration = createTestToolRegistration(tool);
        let prepareCalls = 0;
        const registration: ToolRegistration = {
            ...baseRegistration,
            prepare(input, control) {
                prepareCalls += 1;
                return baseRegistration.prepare(input, control);
            },
        };
        let observedActionId: string | undefined;
        const trajectory = new InMemoryTrajectoryStore();
        const result = await new Runner({
            trajectoryStore: trajectory,
            store: new JsonFileGoalStore(directory),
            executor: createStepExecutor(async ({ goal }: StepExecutionInput) => {
                const lastStep = goal.state.run.lastStep;

                observedActionId = lastStep?.kind === "action"
                    ? lastStep.action.actionId
                    : undefined;
                return {
                    kind: "complete" as const,
                    evidenceSequences: [
                        committedToolEvidenceSequence(trajectory, goal.state.run.committedThroughSequence),
                    ],
                    summary: "跨进程重放后完成",
                };
            }, async () => ({ kind: "accept" })),
            toolRegistry: {
                get(toolId) {
                    return toolId === READ_FILE_TOOL_ID ? registration : undefined;
                },
            },
        }).run({ goalId, runId });

        process.stdout.write(JSON.stringify({
            result,
            observedActionId,
            prepareCalls,
            replayPolicy: registration.replayPolicy,
        }));
        return;
    }

    if (mode === "run-action-lifecycle") {
        if (
            directory === undefined
            || goalId === undefined
            || runId === undefined
            || workspaceRoot === undefined
        ) {
            throw new Error(
                "run-action-lifecycle requires directory, goalId, runId, and workspaceRoot",
            );
        }

        const events: string[] = [];
        const baseStore = new JsonFileGoalStore(directory);
        const store: GoalStore = {
            async restore(id) {
                events.push("restore");
                return baseStore.restore(id);
            },
            async save(goal) {
                const pending = goal.state.run.pendingAction;
                events.push(
                    `save:${goal.state.run.status}:${goal.state.run.stepCount}:${pending?.status ?? "none"}`,
                );
                await baseStore.save(goal);
            },
        };
        const tool = new ReadFileTool(workspaceRoot);
        const observedActionIds: string[] = [];
        const recordingTool: BoundTool<ReadFileInput> = {
            definition: tool.definition,
            replayPolicy: tool.replayPolicy,
            validate: (input) => tool.validate(input),
            execute: async (request, control) => {
                observedActionIds.push(request.actionId);
                events.push(`tool:${request.actionId}`);
                return tool.execute(request, control);
            },
        };
        const lifecycleTrajectory = trajectoryStoreFor(store);
        const executor: StepExecutor = createStepExecutor(async ({ goal: currentGoal }: StepExecutionInput) => {
            events.push(`executor:${currentGoal.state.run.stepCount}`);

            if (currentGoal.state.run.stepCount === 0) {
                return {
                    kind: "tool_call",
                    action: {
                        actionId: "action-lifecycle",
                        toolId: READ_FILE_TOOL_ID,
                        input: { path: "README.md" },
                    },
                };
            }

            return {
                kind: "complete",
                evidenceSequences: [
                    committedToolEvidenceSequence(lifecycleTrajectory, currentGoal.state.run.committedThroughSequence),
                ],
                summary: "生命周期完成",
            };
        }, async () => ({ kind: "accept" }));
        const result = await new Runner({
            trajectoryStore: lifecycleTrajectory,
            store,
            executor,
            toolRegistry: {
                get(id) {
                    return id === READ_FILE_TOOL_ID
                        ? createTestToolRegistration(recordingTool)
                        : undefined;
                },
            },
        }).run({ goalId, runId });

        process.stdout.write(JSON.stringify({ result, events, observedActionIds }));
        return;
    }

    if (mode === "run-manual-replay") {
        if (directory === undefined || goalId === undefined || runId === undefined) {
            throw new Error("run-manual-replay requires directory, goalId, and runId");
        }

        let toolCalls = 0;
        let executorCalls = 0;
        const MANUAL_INPUT_SCHEMA = openObjectSchema();
        const tool: BoundTool<Readonly<Record<string, string>>> = {
            definition: {
                id: "manual_tool",
                description: "需要人工确认的 Tool",
                inputBinding: createTestBinding("test.manual_tool", MANUAL_INPUT_SCHEMA),
                isReadOnly: false,
            },
            replayPolicy: "manual",
            validate: () => ({ ok: true }),
            async execute() {
                toolCalls += 1;
                return { kind: "success", output: "不应执行", summary: "不应执行" };
            },
        };
        const baseRegistration = createTestToolRegistration(tool);
        let prepareCalls = 0;
        const registration: ToolRegistration = {
            ...baseRegistration,
            prepare(input, control) {
                prepareCalls += 1;
                return baseRegistration.prepare(input, control);
            },
        };
        const result = await new Runner({
            trajectoryStore: new InMemoryTrajectoryStore(),
            store: new JsonFileGoalStore(directory),
            executor: createStepExecutor(async () => {
                executorCalls += 1;
                return { kind: "complete", evidenceSequences: [], summary: "不应执行" };
            }, async () => ({ kind: "accept" })),
            toolRegistry: {
                get(id) {
                    return id === "manual_tool"
                        ? registration
                        : undefined;
                },
            },
        }).run({ goalId, runId });

        process.stdout.write(JSON.stringify({
            result,
            toolCalls,
            executorCalls,
            prepareCalls,
            replayPolicy: registration.replayPolicy,
        }));
        return;
    }

    if (mode === "run-authorized-action") {
        if (
            directory === undefined
            || goalId === undefined
            || runId === undefined
            || workspaceRoot === undefined
            || authorizedActionId === undefined
        ) {
            throw new Error(
                "run-authorized-action requires directory, goalId, runId, workspaceRoot, and authorizedActionId",
            );
        }

        const store = new JsonFileGoalStore(directory);
        const authorizedTrajectory = trajectoryStoreFor(store);
        const buildRunner = (observe: (actionId: string) => void) => new Runner({
            trajectoryStore: authorizedTrajectory,
            store,
            executor: createStepExecutor(async ({ goal }: StepExecutionInput) => {
                return {
                    kind: "complete",
                    evidenceSequences: [
                        committedToolEvidenceSequence(authorizedTrajectory, goal.state.run.committedThroughSequence),
                    ],
                    summary: "授权后完成",
                };
            }, async () => ({ kind: "accept" })),
            toolRegistry: {
                get(id) {
                    if (id !== READ_FILE_TOOL_ID) {
                        return undefined;
                    }

                    const base = new ReadFileTool(workspaceRoot);

                    const decorated: BoundTool<ReadFileInput> = {
                        definition: base.definition,
                        replayPolicy: base.replayPolicy,
                        validate: (input) => base.validate(input),
                        execute: async (request, control) => {
                            observe(request.actionId);
                            return base.execute(request, control);
                        },
                    };
                    return createTestToolRegistration(decorated);
                },
            },
        });

        const wrongObserved: string[] = [];
        const wrong = await buildRunner((actionId) => wrongObserved.push(actionId)).run(
            { goalId, runId },
            { authorizedActionId: "wrong-action-id" },
        );

        const correctObserved: string[] = [];
        const correct = await buildRunner((actionId) => correctObserved.push(actionId)).run(
            { goalId, runId },
            { authorizedActionId },
        );

        process.stdout.write(JSON.stringify({
            wrong,
            correct,
            wrongObserved,
            correctObserved,
        }));
        return;
    }

    throw new Error(`Unknown mode: ${mode ?? "undefined"}`);
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
});
