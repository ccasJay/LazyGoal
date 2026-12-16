import {
    ArchitectureSourceTooLarge, architectureContextBinding, approvedArchitectureGroupingText, buildArchitectureProposal,
    readPublishedArchitectureProposal, describeArchitectureTarget, resolveGoalFileScope, scanArchitectureEvidence, type GoalFileRoot,
} from "../../../packages/browser/src/index";
import type { ProposeArchitecture, ReadArchitecture } from "../../../packages/tools/src/index";
import type { GoalStore, GoalTextAttachment, TrajectoryStore } from "../../../packages/runtime/src/index";

const unavailable = { kind: "failure", code: "ARCHITECTURE_UNAVAILABLE", retryable: false,
    message: "Architecture evidence is unavailable in this Goal's execution directory." } as const;
const limits = "Indexed static relationships only. No source bodies, dynamic calls, or unindexed dependencies.";

/**
 * 将架构查询装配进现有 Agent 工具授权。每次读取确认当前 Run 和挂载根，不使用前端选择、
 * 其他项目主目录、旧回执或附加搜索根。范围缺失时拒绝，不切换路径。
 * @example
 * const readArchitecture = createArchitectureAccess(workspaceRoot, dataDirectory, store, resolveFileRoot);
 */
export function createArchitectureAccess(
    workspaceRoot: string, dataDirectory: string, goals: Pick<GoalStore, "restore">,
    resolveFileRoot: (goalId: string) => Promise<GoalFileRoot>,
): ReadArchitecture {
    return async ({ goalId, runId }, input, control) => {
        control?.signal?.throwIfAborted();
        try {
            const graph = await scopedArchitecture(workspaceRoot, dataDirectory, goals, resolveFileRoot,
                goalId, runId, control?.signal);
            if (graph === undefined || graph.contextRevision === undefined) return unavailable;

            if (input.view === "overview") {
                const components = graph.components.filter(component => component.id.length <= 512).slice(0, 12)
                    .map(({ id, kind }) => ({ id, kind }));
                return { kind: "success", summary: "Read an architecture overview.", output: {
                    revision: graph.contextRevision, fileCount: graph.files.length,
                    componentCount: graph.components.length, omittedComponents: graph.components.length - components.length,
                    relationshipCount: graph.dependencies.length, ruleStatus: graph.ruleStatus ?? "loaded", components, limits,
                } };
            }
            const target = input.view === "edge" ? { kind: "edge" as const, from: input.target!, to: input.destination! }
                : { kind: "node" as const, id: input.target! };
            const evidence = describeArchitectureTarget(graph, target);
            if (!evidence) return { kind: "failure", code: "ARCHITECTURE_TARGET_NOT_FOUND", retryable: false,
                message: "No matching target was found in the current architecture index." };
            return { kind: "success", summary: "Read a selected part of the architecture.",
                output: { revision: graph.contextRevision, ...evidence.facts, limits } };
        } catch (error) {
            return architectureFailure(error);
        }
    };
}

function architectureFailure(error: unknown) {
    if (error instanceof ArchitectureSourceTooLarge) return {
        kind: "failure", code: "ARCHITECTURE_SOURCE_TOO_LARGE", retryable: false,
        message: `Source file ${error.relativePath} exceeds the 1 MiB architecture limit.`,
    } as const;
    if (typeof error === "object" && error !== null && "status" in error && error.status === 413) return {
        kind: "failure", code: "ARCHITECTURE_SCAN_LIMIT", retryable: false,
        message: "The execution directory exceeds the total architecture scan budget.",
    } as const;
    return unavailable;
}

/** 仅在当次提案 Run 内验证并发布虚拟分组。工具结果以原生 Observation 提交。 */
export function createArchitectureProposalAccess(
    workspaceRoot: string, dataDirectory: string, goals: Pick<GoalStore, "restore">,
    resolveFileRoot: (goalId: string) => Promise<GoalFileRoot>,
): ProposeArchitecture {
    return async ({ goalId, runId }, input, control) => {
        try {
            const graph = await scopedArchitecture(workspaceRoot, dataDirectory, goals, resolveFileRoot,
                goalId, runId, control?.signal, true);
            if (graph === undefined) return unavailable;
            const result = buildArchitectureProposal(graph, input);
            if (!result.ok) return { kind: "failure", code: result.error.toUpperCase(), retryable: false,
                message: result.error === "architecture_proposal_stale" ? "Read the current revision and retry."
                    : "Use distinct layer names and only current scanned component IDs, without duplicate members." };
            const { layers, baseline, ...identity } = result.proposal;
            return { kind: "success", summary: "Architecture comparison is ready for user review. No source files were changed.",
                output: { ...identity, baseline: { ...baseline }, layers: layers.map(({ name, components }) => ({ name, components: [...components] })) } };
        } catch (error) {
            return architectureFailure(error);
        }
    };
}

async function scopedArchitecture(
    workspaceRoot: string, dataDirectory: string, goals: Pick<GoalStore, "restore">,
    resolveFileRoot: (goalId: string) => Promise<GoalFileRoot>, goalId: string, runId: string,
    signal?: AbortSignal, requireProposal = false,
) {
    async function isCurrent() {
        const run = (await goals.restore(goalId))?.state.run;
        return run?.id === runId && (!requireProposal || run.purpose === "architecture-proposal");
    }
    signal?.throwIfAborted();
    if (!await isCurrent()) return undefined;
    const scope = await resolveGoalFileScope(resolveFileRoot, goalId);
    if (scope.root.path !== workspaceRoot) return undefined;
    const stillAuthorized = async () => (await resolveGoalFileScope(resolveFileRoot, goalId)).scope === scope.scope
        && await isCurrent();
    try {
        const graph = await scanArchitectureEvidence({ root: scope.root, binding: architectureContextBinding(dataDirectory, scope.scope),
            ...(signal === undefined ? {} : { signal }) });
        signal?.throwIfAborted();
        return await stillAuthorized() ? graph : undefined;
    } catch (error) {
        signal?.throwIfAborted();
        if (error instanceof ArchitectureSourceTooLarge && !await stillAuthorized()) return undefined;
        throw error;
    }
}

/**
 * 批准的实施附件在路由和实际 Runner 首次派发时重验。拒绝在此期间目录、规则或文件内容漂移。
 * @example
 * const verify = createArchitectureApprovalVerifier(dataDirectory, goalStore, trajectoryStore, resolveFileRoot);
 */
export function createArchitectureApprovalVerifier(
    dataDirectory: string, goals: Pick<GoalStore, "restore">, trajectories: Pick<TrajectoryStore, "readWithBoundary">,
    resolveRoot: (goalId: string) => Promise<GoalFileRoot>,
): (goalId: string, attachment: GoalTextAttachment, signal?: AbortSignal) => Promise<boolean> {
    return async (goalId, attachment, signal) => {
        const approval = attachment.architectureImplementation;
        if (!approval) return false;
        try {
            signal?.throwIfAborted();
            const scope = await resolveGoalFileScope(resolveRoot, goalId);
            const proof = await readPublishedArchitectureProposal(goals, trajectories, goalId, approval.runId, approval.sequence);
            if (!proof?.implementationAllowed || proof.revision !== approval.revision
                || approvedArchitectureGroupingText(proof) !== attachment.text) return false;
            const graph = await scanArchitectureEvidence({ root: scope.root, binding: architectureContextBinding(dataDirectory, scope.scope),
                ...(signal === undefined ? {} : { signal }) });
            signal?.throwIfAborted();
            return graph.contextRevision === approval.revision && (await resolveGoalFileScope(resolveRoot, goalId)).scope === scope.scope;
        } catch {
            signal?.throwIfAborted();
            return false;
        }
    };
}
