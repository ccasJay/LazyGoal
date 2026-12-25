import {runDesktopSidecar} from "./desktop-sidecar";

const shutdown = Promise.withResolvers<void>();
process.once("SIGTERM", () => shutdown.resolve());
process.once("SIGINT", () => shutdown.resolve());
process.stdout.on("error", () => undefined);

const code = await runDesktopSidecar({
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
    env:process.env,
    // Linux 桌面没有命令沙箱；发布的入口不能通过环境变量启用执行宿主。
    ...(process.platform === "linux" ? { linuxPreview: true } : {}),
    shutdown: shutdown.promise,
}).catch((error: unknown) => {
    process.stderr.write(`lazygoal sidecar: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
});

process.exit(code);
