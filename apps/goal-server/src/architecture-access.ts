import {
    architectureContextBinding, describeArchitectureTarget, resolveGoalFileScope, scanArchitectureEvidence, type GoalFileRoot,
} from "../../../packages/browser/src/index";
import type { ReadArchitecture } from "../../../packages/tools/src/index";
import type { GoalStore } from "../../../packages/runtime/src/index";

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
        const isCurrent = async () => (await goals.restore(goalId))?.state.run.id === runId;
        try {
            if (!await isCurrent()) return unavailable;
            const scope = await resolveGoalFileScope(resolveFileRoot, goalId);
            if (scope.root.path !== workspaceRoot) return unavailable;
            const graph = await scanArchitectureEvidence({ root: scope.root,
                binding: architectureContextBinding(dataDirectory, scope.scope),
                ...(control?.signal === undefined ? {} : { signal: control.signal }) });
            control?.signal?.throwIfAborted();
            if ((await resolveGoalFileScope(resolveFileRoot, goalId)).scope !== scope.scope || !await isCurrent()
                || graph.contextRevision === undefined) return unavailable;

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
            if (isScanBound(error)) return { kind: "failure", code: "ARCHITECTURE_SCAN_LIMIT", retryable: false,
                message: "The execution directory exceeds the architecture scan budget." };
            return unavailable;
        }
    };
}

function isScanBound(error: unknown) {
    return typeof error === "object" && error !== null && "status" in error && error.status === 413;
}
