import { createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import { isAbsolute } from "node:path";
import {
    buildSeatbeltPolicy, cleanupPrivateTmpDir, createPrivateTmpDir, filterSandboxEnvironment,
    isSeatbeltSupported, killProcessGroup, resolveGitProtectionPaths, sendSignalToProcessGroup, spawnRestrictedCommand,
} from "../../../../packages/sandbox/src/index.js";
import type { CandidateVerifier } from "./delivery-tools.js";

/** 由用户授权的宿主检查项，不从提交、模型或自然语言标准推断可执行文件和参数。 */
export type AuthorizedCandidateCheck = {
    readonly criterion: string; readonly repoId: string; readonly executable: string;
    readonly args: readonly string[]; readonly timeoutMs: number;
};
/** 每个独立验收 Run 的实际授权，由可信宿主按环境、Goal 和委派决定。 */
export type CandidateCheckGrants = (runId: string) => readonly AuthorizedCandidateCheck[] | undefined;

/**
 * 创建只读、无网络的候选验收器。没有支持的隔离后端或显式的授权入口时不暴露能力；
 * 逐项验收均限定在实际候选目录，只保留退出结果、输出大小与摘要，不上传源码或日志。
 */
export function createCandidateVerifier(grants?: CandidateCheckGrants): CandidateVerifier | undefined {
    if (!grants || !isSeatbeltSupported()) return undefined;
    return async (runId, directories, criteria, signal) => {
        const rules = grants(runId);
        if (!rules || rules.length !== criteria.length) throw new Error("Candidate checks have not been authorized for this run");
        const evidence = [];
        for (const criterion of criteria) {
            signal?.throwIfAborted();
            const matches = rules.filter(check => check.criterion === criterion);
            const rule = matches[0];
            if (matches.length !== 1 || !rule || !isAbsolute(rule.executable) ||
                !Number.isSafeInteger(rule.timeoutMs) || rule.timeoutMs <= 0 || rule.timeoutMs > 600_000) {
                throw new Error("An explicit, bounded candidate check is required for every criterion");
            }
            const path = directories[rule.repoId];
            if (!path) throw new Error("Check is not bound to a candidate repository");
            const cwd = await realpath(path);
            const temp = await createPrivateTmpDir();
            try {
                const protectedPaths = await resolveGitProtectionPaths(cwd);
                const policy = buildSeatbeltPolicy({ canonicalWorkspaceRoot: cwd, privateTmpDir: temp,
                    protectedPaths, sandboxMode: "read-only", network: "none" });
                const env = filterSandboxEnvironment({workspaceRoot: cwd, privateTmpDir: temp, env: {}});
                signal?.throwIfAborted();
                const child = spawnRestrictedCommand({cwd, executable: rule.executable, args: rule.args,
                    sandbox:{policy,env}});
                const hash = createHash("sha256");
                let bytes = 0;
                const append = (chunk: Buffer) => { bytes += chunk.length; hash.update(chunk); };
                child.stdout?.on("data",append); child.stderr?.on("data",append);
                let timedOut = false;
                let terminate: ReturnType<typeof killProcessGroup> | undefined;
                const stop = () => { terminate ??= killProcessGroup(child); };
                const timer = setTimeout(() => { timedOut=true; stop(); },rule.timeoutMs);
                signal?.addEventListener("abort",stop,{once:true});
                try {
                    const result = await new Promise<{code:number|null;sig:NodeJS.Signals|null}>((resolve,reject)=>{
                        child.once("error",reject);
                        child.once("close",(code,sig)=>resolve({code,sig}));
                    });
                    signal?.throwIfAborted();
                    evidence.push({criterion,passed: !timedOut && result.code===0 && result.sig===null,
                        evidence:`repo=${rule.repoId} exit=${result.code ?? result.sig ?? "unknown"} timedOut=${timedOut} bytes=${bytes} sha256=${hash.digest("hex")}`});
                } finally {
                    clearTimeout(timer);
                    signal?.removeEventListener("abort",stop);
                    terminate?.cancelGrace();
                    sendSignalToProcessGroup(child,"SIGKILL");
                }
            } finally {
                await cleanupPrivateTmpDir(temp);
            }
        }
        return evidence;
    };
}
