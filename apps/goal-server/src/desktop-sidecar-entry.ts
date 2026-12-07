import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { RIPGREP_PATH_ENV } from "../../../packages/tools/src/index";
import { runDesktopSidecar } from "./desktop-sidecar";
import { PACKAGED_RIPGREP, PACKAGED_WORKER_ENTRY } from "./packaging-paths";
import { ProcessExitPort } from "./process-exit";
import { WORKER_ENTRY_ENV } from "./runtime";

/**
 * 打包 sidecar 的进程入口。
 *
 * @remarks
 * 只做进程边界接线：把标准流交给 {@link runDesktopSidecar}，把 SIGTERM/SIGINT
 * 转成同一个关闭信号，并按返回码退出。打包产物中同目录存在 `worker-process-entry.mjs`
 * 时，把它设为 Worker 入口覆盖；存在 `bin/rg` 时，把它的绝对路径设为 rg 覆盖，
 * 让 Bash 工具不再依赖系统命令。开发环境缺少这两个文件时不设置对应变量，Worker
 * 继续使用源码 `.ts` 入口，Bash 继续使用 `@vscode/ripgrep`。
 */

const siblingWorkerEntry = fileURLToPath(new URL(`./${PACKAGED_WORKER_ENTRY}`, import.meta.url));
const siblingRipgrep = fileURLToPath(new URL(`./${PACKAGED_RIPGREP}`, import.meta.url));
const env: NodeJS.ProcessEnv = { ...process.env };
if (existsSync(siblingWorkerEntry)) env[WORKER_ENTRY_ENV] = siblingWorkerEntry;
if (existsSync(siblingRipgrep)) env[RIPGREP_PATH_ENV] = siblingRipgrep;

const shutdown = Promise.withResolvers<void>();
process.once("SIGTERM", () => shutdown.resolve());
process.once("SIGINT", () => shutdown.resolve());
process.stdout.on("error", () => undefined);

const code = await runDesktopSidecar({
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
    env,
    // Linux 桌面没有命令沙箱；发布的入口不能通过环境变量启用执行宿主。
    ...(process.platform === "linux" ? { linuxPreview: true } : {}),
    shutdown: shutdown.promise,
}).catch((error: unknown) => {
    process.stderr.write(`lazygoal sidecar: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
});

new ProcessExitPort().exit(code);
