import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { AgentProfileConfigurationError } from "../../../packages/storage/src/index";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { createDefaultToolRegistrations } from "../../../packages/tools/src/index";
import { createCompositionRoot, createDefaultToolPolicy } from "../src/composition-root";
import {
    assertSupervisorProfile,
    SUPERVISOR_PROFILE_TOOL_IDS,
} from "../src/runtime/supervisor-profile";

function registry(): InMemoryToolRegistry {
    return new InMemoryToolRegistry(createDefaultToolRegistrations(process.cwd(), {
        processManager: {
            start: async () => { throw new Error("not used"); },
            read: async () => { throw new Error("not used"); },
            stop: async () => { throw new Error("not used"); },
        } as never,
        processSessionStore: {} as never,
    }));
}

function profile(toolIds: readonly string[]) {
    return { id: "supervisor", name: "Supervisor", description: "d", systemPrompt: "s", instructions: [], toolIds };
}

test("supervisor Profile 接受白名单内的工具", () => {
    assert.doesNotThrow(() => assertSupervisorProfile(profile(SUPERVISOR_PROFILE_TOOL_IDS), registry(), "/p/supervisor.json"));
});

test("supervisor Profile 拒绝白名单外的工具", () => {
    assert.throws(
        () => assertSupervisorProfile(profile(["write_file"]), registry(), "/p/supervisor.json"),
        (error: unknown) => error instanceof AgentProfileConfigurationError
            && error.code === "INVALID_AGENT_PROFILE"
            && /write_file/.test(error.message),
    );
});

test("supervisor Profile 拒绝未注册的 Tool", () => {
    const empty = new InMemoryToolRegistry([]);
    assert.throws(
        () => assertSupervisorProfile(profile(["read_file"]), empty, "/p/supervisor.json"),
        (error: unknown) => error instanceof AgentProfileConfigurationError
            && /未注册/.test(error.message),
    );
});

test("启动时拒绝工具越界的 supervisor Profile", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-supervisor-profile-"));
    const home = join(root, "home");
    const profiles = join(home, "agent-profiles");
    try {
        await mkdir(profiles, { recursive: true });
        await mkdir(join(root, "workspace"), { recursive: true });
        await writeFile(
            join(home, "settings.json"),
            `{"providers":{"openai":{"main":{"baseUrl":"https://gateway.example/v1","apiKey":"sk-test","models":[{"id":"m","contextWindow":128000,"maxOutputTokens":8192}]}}},"selection":{"family":"openai","name":"main","model":"m"}}`,
            { encoding: "utf8", mode: 0o600 },
        );
        await writeFile(
            join(profiles, "default.json"),
            `${JSON.stringify({ schemaVersion: 1, id: "default", name: "Default", description: "d", systemPrompt: "s", instructions: [], toolIds: ["read_file"] })}\n`,
            { encoding: "utf8", mode: 0o600 },
        );
        await writeFile(
            join(profiles, "supervisor.json"),
            `${JSON.stringify({ schemaVersion: 1, id: "supervisor", name: "Supervisor", description: "d", systemPrompt: "s", instructions: [], toolIds: ["write_file"] })}\n`,
            { encoding: "utf8", mode: 0o600 },
        );

        await assert.rejects(
            createCompositionRoot({
                cwd: join(root, "workspace"),
                env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
                allowUnconfiguredModels: true,
                toolPolicy: createDefaultToolPolicy(),
            }),
            (error: unknown) => error instanceof AgentProfileConfigurationError
                && /supervisor Profile 不允许声明 Tool "write_file"/.test(error.message),
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
