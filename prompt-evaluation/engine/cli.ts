import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

import { runGepaReflectCli } from "./reflection-bridge.js";
import { runGepaResolveModelsCli } from "./model-bridge.js";

export { runGepaReflectCli, runGepaResolveModelsCli };

/** `eval prompt` CLI 的诊断输出配置。 */
export interface PromptEvaluationCliOptions {
    /** 输出当前不支持的执行状态。 */
    readonly writeError?: (line: string) => void;
}

/**
 * 报告 Prompt Evaluation 执行入口当前不可用。
 *
 * @remarks
 * 此入口不读取请求、不启动 benchmark Worker，也不回退到旧的独立评测执行链。
 * 独立评分与只读检查命令由各自入口继续提供。
 *
 * @param options - 可选的错误输出函数。
 * @returns 固定返回基础设施错误退出码 `1`。
 * @example
 * ```ts
 * const code = await runPromptEvaluationCli({ writeError: console.error });
 * ```
 */
export async function runPromptEvaluationCli(options: PromptEvaluationCliOptions = {}): Promise<number> {
    const writeError = options.writeError ?? ((line: string) => process.stderr.write(`${line}\n`));
    writeError("Prompt Evaluation execution is currently unsupported by the Worker/Trigger runtime.");
    return 1;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

const entrypoint = process.argv[1] === undefined ? undefined : resolve(process.argv[1]);
if (entrypoint === fileURLToPath(import.meta.url)) {
    const rawArgv = process.argv.slice(2);
    const isReflect = rawArgv[0] === "gepa" && rawArgv[1] === "reflect";
    const isResolveModels = rawArgv[0] === "gepa" && rawArgv[1] === "resolve-models";
    const runner = isReflect ? runGepaReflectCli(rawArgv)
        : isResolveModels ? runGepaResolveModelsCli(rawArgv)
            : runPromptEvaluationCli();
    void runner.then((code) => { process.exitCode = code; }).catch((error: unknown) => {
        process.stderr.write(errorMessage(error) + "\n");
        process.exitCode = 1;
    });
}
