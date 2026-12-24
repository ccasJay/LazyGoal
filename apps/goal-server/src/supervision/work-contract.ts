/** 身份来自宿主，不从 A2A 消息声明推断。角色尝试结束不代表 Goal 已验收。 */
export type WorkIdentity = {environmentId:string; role:"assistant"|"supervisor"|"worker"|"verifier"; goalId:string|null; delegationId:string|null; attemptId:string; generation:string};
export type RoleWork = {identity:WorkIdentity; prompt:string; connectionId:string; revision:number; modelId:string; cwd:string};
export type WorkResult = "completed"|"interrupted";
/** 停止请求本身不证明实际停止；只有 done 的终态可作为当前尝试的执行回执。 */
export type WorkHandle = {done:Promise<WorkResult>; interrupt():Promise<void>};
export type RoleExecutor = (work:RoleWork)=>Promise<WorkHandle>;

/** 只在宿主装配阶段安装角色能力，不能从 HTTP、模型或项目文件提供代码。 */
export type RoleOperation = {
    name:string; description:string;
    inputSchema:{type:"object";properties:Record<string,unknown>;required?:string[];additionalProperties:false};
    perform(call:{identity:WorkIdentity;connectionId:string;modelId:string;threadId:string;turnId:string;callId:string;args:unknown}):Promise<string>;
};
