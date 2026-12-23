import { createToolRegistration } from "../../../../packages/tool-core/src/registration";
import { ReadFileTool } from "../../../../packages/tools/src/read-file";
import { WriteFileTool } from "../../../../packages/tools/src/write-file";
import { EditFileTool } from "../../../../packages/tools/src/edit-file";
import { FindFilesTool } from "../../../../packages/tools/src/find-files";
import { ListDirectoryTool } from "../../../../packages/tools/src/list-directory";
import { ApplyPatchTool } from "../../../../packages/tools/src/apply-patch";
import type { Operation, SessionPorts } from "../../../../packages/agent-execution/src/index.js";
import type { DelegatedRun } from "./delegation-worker";
import type { DelegationWorkspace } from "./delegation-workspace";

/**
 * 把已授权的文件工具绑定到专属工作树，不传入额外挂载。授权清单由宿主按当前运行裁定；
 * 仅列出候选能力不足以授权。Shell、网络和 Git 元数据操作不因文件权限而开放。
 */
export function workerTools(workspace: DelegationWorkspace, run: DelegatedRun, allowed: readonly string[]) {
    if (run.role !== "worker" || run.identityId !== workspace.workerId || run.delegationId !== workspace.delegationId
        || run.goalId !== workspace.goalId || run.environmentId !== workspace.environmentId) throw new Error("Worker tool owner mismatch");
    const root = workspace.executionRoot;
    const registrations = [
        createToolRegistration(new ReadFileTool(root)), createToolRegistration(new EditFileTool(root)),
        createToolRegistration(new WriteFileTool(root)), createToolRegistration(new ApplyPatchTool(root)),
        createToolRegistration(new FindFilesTool(root)), createToolRegistration(new ListDirectoryTool(root)),
    ].filter(registration => allowed.includes(registration.definition.id));
    const tools = new Map(registrations.map(registration => [registration.definition.id,registration]));
    const ports: Pick<SessionPorts,"authorize"|"execute"> = {
        async authorize(op: Operation) { return tools.has(op.name); },
        async execute(op: Operation, signal?: AbortSignal) {
            const tool = tools.get(op.name);
            if (!tool) throw new Error("Tool not granted to this workspace");
            const control = signal ? { signal } : {};
            const action = tool.prepare(op.input, control);
            if (!action.ok) return { kind:"failure", code: action.error.code, message:action.error.message };
            const observation = await action.execute(op.id, { goalId:run.goalId,runId:run.runId }, control);
            return observation;
        },
    };
    return { names: [...tools.keys()], ...ports };
}
