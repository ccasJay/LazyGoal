import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { refreshArchitectureCrap } from "../../../packages/browser/src/index";
import {
    resolveLazyGoalHomePaths,
    resolveWorkspaceHomePaths,
} from "../../../packages/config/src/index";

export interface CliRunOptions {
    readonly cwd?: string;
    readonly env?: NodeJS.ProcessEnv;
    readonly writeOutput?: (message: string) => void;
    readonly writeError?: (message: string) => void;
}

export type CliCommand =
    | { readonly kind: "help" }
    | { readonly kind: "metrics_refresh"; readonly scope: string }
    | { readonly kind: "legacy"; readonly command: string };

const USAGE = [
    "LazyGoal CLI",
    "",
    "Usage:",
    "  lazygoal                            Show this help.",
    "  lazygoal run --headless --workspace <path> --model <id>",
    "             [--max-steps <n>] [--timeout-ms <ms>] --output-dir <path>",
    "             [--max-requests <n>] [--reasoning-effort <level>]",
    "                                      Run one task read from standard input.",
    "  lazygoal metrics refresh --scope <scope>",
    "                                      Collect test coverage and update the CRAP",
    "                                      snapshot for a workspace scope. Supported",
    "                                      scopes: packages/<name>, apps/goal-server",
    "                                      and apps/goal-board.",
    "  lazygoal eval prompt                Prompt Evaluation (execution currently unavailable).",
    "  lazygoal gepa <command>             Manage GEPA optimization runs.",
    "  lazygoal harness2 <command>         Manage Harness2 optimization runs.",
].join("\n");

export function parseCliArgs(argv: readonly string[]): CliCommand {
    if (argv.length === 0) {
        return { kind: "help" };
    }
    const first = argv[0];
    if (first === "metrics" && argv[1] === "refresh" && argv[2] === "--scope" && argv[3] !== undefined && argv.length === 4) {
        return { kind: "metrics_refresh", scope: argv[3] };
    }
    if (first === "-c" || first === "--continue") {
        return { kind: "legacy", command: "-c" };
    }
    if (first === "resume") {
        return { kind: "legacy", command: "resume" };
    }
    if (first === "inspect") {
        return { kind: "legacy", command: "inspect" };
    }
    throw new Error(`Unknown command line arguments: ${argv.join(" ")}`);
}

export async function runCli(
    argv: readonly string[] = process.argv.slice(2),
    options: CliRunOptions = {},
): Promise<number> {
    const writeError = options.writeError ?? ((message: string) => {
        console.error(message);
    });
    const writeOutput = options.writeOutput ?? ((message: string) => {
        console.log(message);
    });
    if (argv[0] === "run") {
        const { runHeadless } = await import("./headless");
        return runHeadless(argv.slice(1), options.env ?? process.env, writeOutput, writeError);
    }
    let command: CliCommand;

    try {
        command = parseCliArgs(argv);
    } catch (error: unknown) {
        writeError(error instanceof Error ? error.message : String(error));
        return 2;
    }

    if (command.kind === "help") {
        writeOutput(USAGE);
        return 0;
    }

    if (command.kind === "legacy") {
        writeError(`The terminal command "${command.command}" was removed. Run "lazygoal" to list the available commands.`);
        return 2;
    }

    try {
        const workspaceRoot = resolve(options.cwd ?? process.cwd());
        const homePaths = resolveLazyGoalHomePaths(options.env ?? process.env);
        const workspaceHomePaths = await resolveWorkspaceHomePaths(homePaths, workspaceRoot);
        const result = await refreshArchitectureCrap({
            workspaceRoot,
            scope: command.scope,
            workspaceDataDirectory: workspaceHomePaths.workspaceDirectory,
        });
        if (!result.ok) {
            writeError(result.error);
            return 1;
        }
        writeOutput(`CRAP snapshot updated: ${result.scope}, ${result.fileCount} files, ${result.functionCount} functions, collected ${result.collectedAt}`);
        return 0;
    } catch (error) {
        writeError(error instanceof Error ? error.message : String(error));
        return 1;
    }
}

const entrypoint = process.argv[1] === undefined
    ? undefined
    : resolve(process.argv[1]);

if (entrypoint === fileURLToPath(import.meta.url)) {
    void runCli().then((exitCode) => {
        process.exitCode = exitCode;
    }).catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
    });
}
