import { mkdir, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";

import type { AgentProfile } from "../../../packages/runtime/src/index";
import { createCompositionRoot, type CompositionRootOptions } from "../src/composition-root";
import { createRuntimeComposition, type RuntimeCompositionOptions } from "../src/runtime";

type ProfileFileFixture = {
    readonly schemaVersion: 1;
    readonly id: string;
    readonly name: string;
    readonly description: string;
    readonly systemPrompt: string;
    readonly instructions: readonly string[];
    readonly toolIds: readonly string[];
};

export const DEFAULT_PROFILE_FILE: ProfileFileFixture = {
    schemaVersion: 1,
    id: "default",
    name: "Default",
    description: "通用 LazyGoal Agent",
    systemPrompt:
        "You are LazyGoal, an English-speaking goal-driven coding agent. "
        + "Follow the frozen task and report progress clearly.",
    instructions: [
        "Use only the tools authorized by the frozen profile.",
        "Reason from the current Goal, messages, and context epoch before acting.",
        "Keep context epoch results concise and follow the required JSON response protocol.",
    ],
    toolIds: ["read_file"],
};

export async function writeDefaultProfile(
    workspaceRoot: string,
    profile: ProfileFileFixture = DEFAULT_PROFILE_FILE,
): Promise<void> {
    const directory = join(workspaceRoot, "lazygoal-home", "agent-profiles");
    await mkdir(directory, { recursive: true });
    await writeFile(
        join(directory, "default.json"),
        `${JSON.stringify(profile, null, 2)}\n`,
        "utf8",
    );
}


// Narrow test tool registries use the same fixed compatibility file as a workspace.
async function installAgentFixture(
    options: RuntimeCompositionOptions,
    profile: AgentProfile | undefined,
): Promise<NodeJS.ProcessEnv | undefined> {
    if (profile === undefined) return options.env;
    const home = options.env?.LAZYGOAL_HOME ?? (options.cwd === undefined ? "" : join(options.cwd, ".test-home"));
    const roots = [tmpdir(), await realpath(tmpdir())];
    const isolated = isAbsolute(home) && roots.some(root => {
        const path = relative(root, home);
        return path !== "" && path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
    });
    if (!isolated) throw new Error("Agent fixture requires a temporary LazyGoal Home");
    const directory = join(home, "agent-profiles");
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, "default.json"), JSON.stringify({
        schemaVersion: 1, ...profile, id: "default", name: profile.name ?? "Fixture",
        description: profile.description ?? "Offline test fixture",
    }), { mode: 0o600 });
    return { ...options.env, LAZYGOAL_HOME: home };
}

export async function createRuntimeCompositionWithAgentFixture(options: RuntimeCompositionOptions & {
    readonly profile?: AgentProfile;
}) {
    const { profile, ...composition } = options;
    const env = await installAgentFixture(composition, profile);
    return createRuntimeComposition({ ...composition, ...(env === undefined ? {} : { env }) });
}

export async function createCompositionRootWithAgentFixture(options: CompositionRootOptions & {
    readonly profile?: AgentProfile;
}) {
    const { profile, ...composition } = options;
    const env = await installAgentFixture(composition, profile);
    return createCompositionRoot({ ...composition, ...(env === undefined ? {} : { env }) });
}
