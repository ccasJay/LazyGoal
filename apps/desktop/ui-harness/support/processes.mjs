import { execFileSync } from "node:child_process";

/** 返回当前全部进程的 PID 与完整命令行。 */
export function processRows() {
  const output = execFileSync("/bin/ps", ["-axo", "pid=,command="], { encoding: "utf8" });
  return output.split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const match = /^(\d+)\s+(.*)$/.exec(line);
      return match === null ? null : { pid: Number(match[1]), command: match[2] };
    })
    .filter((row) => row !== null);
}

/** 返回命令行包含指定片段的进程。 */
export function processesContaining(fragment) {
  return processRows().filter((row) => row.command.includes(fragment));
}

/** 终止与本轮产物相关的遗留进程；只匹配给定片段。 */
export function killProcessesContaining(fragment) {
  for (const row of processesContaining(fragment)) {
    try {
      process.kill(row.pid, "SIGKILL");
    } catch {
      // 进程可能已在扫描后退出。
    }
  }
}

/** 在限定时间内等待谓词成立。 */
export async function waitFor(predicate, { timeoutMs, intervalMs = 200, message }) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(message);
}

/** 等待匹配片段的所有进程退出。 */
export async function waitForProcessesGone(fragment, timeoutMs = 30_000) {
  await waitFor(
    () => processesContaining(fragment).length === 0,
    {
      timeoutMs,
      message: `Processes matching "${fragment}" were still running ${timeoutMs}ms after quit: `
        + processesContaining(fragment).map((row) => `${row.pid} ${row.command}`).join("; "),
    },
  );
}

/** 端口不再接受连接时返回 true。 */
export async function portClosed(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1000) });
    return false;
  } catch {
    return true;
  }
}
