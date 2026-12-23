/**
 * sidecar 打包产物内的固定相对路径。
 *
 * @remarks
 * 构建脚本与进程入口必须对同一组文件名达成一致：入口按自身 `import.meta.url`
 * 解析同目录的 Worker 入口与随包 `rg`，构建脚本则按这些路径写出并与 Tauri 的资源
 * 目录对齐。路径不带前导 `./`，相对于产物目录解析。
 */

/** 桌面 sidecar 入口文件。 */
export const PACKAGED_DESKTOP_ENTRY = "desktop-sidecar.mjs";

/** 独立 Worker 入口文件；sidecar 入口把它写入 `LAZYGOAL_WORKER_ENTRY`。 */
export const PACKAGED_WORKER_ENTRY = "worker-process-entry.mjs";
/** 原生委派 Worker 的 stdio 子进程入口。 */
export const PACKAGED_DELEGATION_ENTRY = "delegation-worker.mjs";

/** 随包提供的 ripgrep 可执行文件；sidecar 入口把它写入 `LAZYGOAL_RG_PATH`。 */
export const PACKAGED_RIPGREP = "bin/rg";
