import type { Data, Operation, SessionPorts } from "../../../../packages/agent-execution/src/index.js";
import type { LLMToolDefinition } from "../../../../packages/llm-core/src/index";
import type { ProjectInstance } from "../project-instance.js";
import { workerTools, type DelegationWorkspace } from "../runtime/index";
import type { RoleRun } from "./roles.js";

/** 宿主装入已验证主体的工具；收据仅在可证明原操作的结果时返回。 */
export type RoleToolset = {
    names: readonly string[];
    descriptions?: Readonly<Record<string,string>>;
    authorize?(operation: Operation,signal?:AbortSignal): boolean | Promise<boolean>;
    execute(operation:Operation,signal?:AbortSignal): Data | Promise<Data>;
    receipt?(operation:Operation,signal?:AbortSignal): {output:Data} | undefined | Promise<{output:Data}|undefined>;
};

/** 为当前工具生成可见定义；业务输入规则仍由实际工具验证。 */
export function describeTools(names: readonly string[], descriptions: Readonly<Record<string,string>>):
    readonly (string | LLMToolDefinition)[] {
    return names.map(id => Object.hasOwn(descriptions,id)
        ? {id,description:descriptions[id]!,parametersSchema:{type:"object"}} : id);
}

/** 从项目许可筛出可用文件工具，再绑定到可信委派的专属工作区。私有模型连接只由宿主持有。 */
export async function createProductionWorkerPorts(project:Pick<ProjectInstance,"coordinationWorkerToolNames"|"coordinationModel">,
    run:RoleRun,workspace:DelegationWorkspace,toolDescriptions:Readonly<Record<string,string>>,
    extraTools: readonly RoleToolset[] = []) {
    const fileNames = await project.coordinationWorkerToolNames();
    const file = workerTools(workspace,run,fileNames);
    const sets = new Map<string, RoleToolset>();
    const descriptions = {...toolDescriptions};
    if (!fileNames.includes("write_file")) {
        // 发布提交与采用依赖都要修改本工作树，普通目录读权限不授予这两项操作。
        delete descriptions.publish_artifact;
        delete descriptions.use_artifact_version;
    }
    const visibleBuiltinNames = Object.keys(descriptions);
    for (const set of [file,...extraTools] as RoleToolset[]) {
        for (const name of set.names) {
            if (sets.has(name) || Object.hasOwn(toolDescriptions,name)) throw new Error("Duplicate Worker tool registration");
            sets.set(name,set);
        }
        Object.assign(descriptions,set.descriptions);
    }
    const model = await project.coordinationModel(run,describeTools([...new Set([...visibleBuiltinNames,...sets.keys()])],descriptions));
    const ports: Omit<SessionPorts,"store"> = {
        decide:model.decide,
        async authorize(operation,signal) {
            const set=sets.get(operation.name);
            if (!set) return false;
            if (set===file && !(await project.coordinationWorkerToolNames()).includes(operation.name)) return false;
            return !set.authorize || await set.authorize(operation,signal);
        },
        async execute(operation,signal) {
            const set=sets.get(operation.name);
            if (!set || (set===file && !(await project.coordinationWorkerToolNames()).includes(operation.name))) {
                throw new Error("Worker tool is not currently granted");
            }
            return set.execute(operation,signal);
        },
        async receipt(operation,signal) {return sets.get(operation.name)?.receipt?.(operation,signal);},
    };
    return {...ports,model:model.model,toolNames:[...sets.keys()]};
}
