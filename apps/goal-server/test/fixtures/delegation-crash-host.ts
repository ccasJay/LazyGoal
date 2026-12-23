import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DelegationWorkers, type DelegatedRun } from "../../src/runtime/delegation-worker";

// 测试专用父进程；调用者只在同一仓库两项委派分别抵达明确的持久化边界后终止此进程。
const [data, projectRoot] = process.argv.slice(2);
if (!data || !projectRoot || !process.send) throw new Error("Crash-host fixture requires an isolated workspace and IPC");
const host = new DelegationWorkers(new DatabaseSync(join(data,"coordination.sqlite")),data);
const park = (): Promise<never> => new Promise(() => {});
async function openRun(name: "known" | "unknown", projectRoot: string) {
    const run: DelegatedRun = {environmentId:"environment",goalId:"goal",identityId:"worker-" + name,role:"worker",
        delegationId:"delegation-" + name,sessionId:"session-" + name,runId:"run-" + name};
    const ws = await host.prepare(run,{repositoryId:"repo",projectRoot});
    await host.advance(run,ws,{kind:"start",runId:run.runId,model:"scripted",task:"Append once"},{
        async decide(cp) {
            if (cp.history.some(entry => entry.kind === "tool")) {
                process.send!({parked:name}); // 已经持久化输出；还没有下一次模型应答。
                return park();
            }
            return {kind:"tool",name:"append-once",input:null};
        },
        async authorize(op) { return op.name === "append-once"; },
        async execute() {
            appendFileSync(join(ws.executionRoot,"shared.txt"),"-one");
            if (name === "unknown") {
                process.send!({parked:name}); // 文件已修改，工具结果还未返回。
                return park();
            }
            return "appended";
        },
    },"assigned-" + name);
}
await Promise.all([openRun("known", projectRoot),openRun("unknown", projectRoot)]);
