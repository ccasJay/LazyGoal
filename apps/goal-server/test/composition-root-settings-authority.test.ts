import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { LegacySettingsLayoutError } from "../../../packages/config/src/index";
import { LLMConfigurationError } from "../../../packages/llm-core/src/index";
import { createGoal, type GoalModelSelection } from "../../../packages/runtime/src/index";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { createCompositionRoot, createDefaultToolPolicy } from "../src/composition-root";
import { ModelBindingUnavailableError } from "../src/runtime/composition";

const SETTINGS_KEY = "sk-canary-settings";
const ENV_KEY = "sk-canary-environment";

const agentProfile = {
    id: "default",
    systemPrompt: "System prompt",
    instructions: [],
    toolIds: [],
};

const settingsText = `{
  "providers": {
    "openai": {
      "main": {
        "baseUrl": "https://gateway.example/v1",
        "apiKey": "${SETTINGS_KEY}",
        "models": [{ "id": "gpt-4.1-mini", "contextWindow": 128000, "maxOutputTokens": 8192 }]
      }
    }
  },
  "selection": { "family": "openai", "name": "main", "model": "gpt-4.1-mini" }
}
`;

async function withHome(
    write: (home: string) => Promise<void>,
    verify: (home: string, workspace: string, dataDirectory: string) => Promise<void>,
): Promise<void> {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-settings-authority-"));
    const home = join(root, "home");
    const workspace = join(root, "workspace");
    const dataDirectory = join(root, "data");
    await Promise.all([
        mkdir(home, { recursive: true }),
        mkdir(workspace, { recursive: true }),
        mkdir(dataDirectory, { recursive: true }),
    ]);
    try {
        await write(home);
        await verify(home, workspace, dataDirectory);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
}

test("设置文件的 selection 提供启动连接与默认模型选择", async () => {
    await withHome(async (home) => {
        await writeFile(join(home, "settings.json"), settingsText, { encoding: "utf8", mode: 0o600 });
    }, async (home, workspace, dataDirectory) => {
        const root = await createCompositionRoot({
            cwd: workspace,
            dataDirectory,
            env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
            profile: agentProfile,
            toolPolicy: createDefaultToolPolicy(),
        });
        try {
            assert.equal(root.llmConfig?.provider, "main");
            assert.equal(root.llmConfig?.apiKey, SETTINGS_KEY);
            assert.equal(root.llmConfig?.model, "gpt-4.1-mini");
            assert.equal((root.llmConfig as { baseURL?: string } | undefined)?.baseURL, "https://gateway.example/v1");
            assert.equal(root.defaultModelSelection!.provider, "openai", "默认选择的 provider 是适配器家族");
            assert.equal(root.defaultModelSelection!.name, "main", "默认选择记录连接实例名");
            assert.equal(root.defaultModelSelection!.modelId, "gpt-4.1-mini");
            assert.deepEqual(root.providerDeclarations().map(declaration => declaration.provider), ["main"]);
        } finally {
            await root.resources.closeAll().catch(() => undefined);
        }
    });
});

test("环境变量优先于设置文件的 selection", async () => {
    await withHome(async (home) => {
        await writeFile(join(home, "settings.json"), settingsText, { encoding: "utf8", mode: 0o600 });
    }, async (home, workspace, dataDirectory) => {
        const root = await createCompositionRoot({
            cwd: workspace,
            dataDirectory,
            env: {
                LAZYGOAL_HOME: home,
                LLM_PROVIDER: "openai",
                LLM_MODEL: "gpt-4o",
                LLM_API_KEY: ENV_KEY,
            } as NodeJS.ProcessEnv,
            profile: agentProfile,
            toolPolicy: createDefaultToolPolicy(),
        });
        try {
            assert.equal(root.llmConfig?.provider, "openai");
            assert.equal(root.llmConfig?.apiKey, ENV_KEY, "显式环境变量必须优先于设置文件");
            assert.equal(root.llmConfig?.model, "gpt-4o");
        } finally {
            await root.resources.closeAll().catch(() => undefined);
        }
    });
});

test("既无环境变量也无设置文件时启动失败并指出去处", async () => {
    await withHome(async () => undefined, async (home, workspace, dataDirectory) => {
        await assert.rejects(
            createCompositionRoot({
                cwd: workspace,
                dataDirectory,
                env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
                profile: agentProfile,
                toolPolicy: createDefaultToolPolicy(),
            }),
            (error: unknown) => {
                assert.ok(error instanceof LLMConfigurationError);
                assert.match(error.message, /settings\.json/);
                assert.match(error.message, /LLM_\* environment variables/);
                return true;
            },
        );
    });
});

test("旧布局文件存在而设置文件缺失时启动失败并逐个列出旧路径", async () => {
    await withHome(async (home) => {
        await writeFile(join(home, "config.toml"), "[llm]\nprovider = \"main\"\n");
        await writeFile(join(home, "provider-profiles.json"), "{\"version\":1,\"profiles\":[]}\n");
        await mkdir(join(home, "profiles"), { recursive: true });
        await writeFile(join(home, "profiles", "default.toml"), "[llm]\nprovider = \"main\"\n");
    }, async (home, workspace, dataDirectory) => {
        await assert.rejects(
            createCompositionRoot({
                cwd: workspace,
                dataDirectory,
                env: {
                    LAZYGOAL_HOME: home,
                    LLM_PROVIDER: "openai",
                    LLM_MODEL: "gpt-4o",
                    LLM_API_KEY: ENV_KEY,
                } as NodeJS.ProcessEnv,
                profile: agentProfile,
                toolPolicy: createDefaultToolPolicy(),
            }),
            (error: unknown) => {
                assert.ok(error instanceof LegacySettingsLayoutError);
                assert.equal(error.files.length, 3);
                assert.ok(error.files.some(file => file.endsWith("config.toml")));
                assert.ok(error.files.some(file => file.endsWith("provider-profiles.json")));
                assert.ok(error.files.some(file => file.endsWith("default.toml")));
                return true;
            },
        );
    });
});

test("恢复只按连接名解析：连接不存在、模型未声明或缺少连接名都阻断且不回退", async () => {
    await withHome(async (home) => {
        await writeFile(join(home, "settings.json"), settingsText, { encoding: "utf8", mode: 0o600 });
    }, async (home, workspace, dataDirectory) => {
        const root = await createCompositionRoot({
            cwd: workspace,
            dataDirectory,
            env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
            profile: agentProfile,
            toolPolicy: createDefaultToolPolicy(),
        });
        try {
            const resolved: GoalModelSelection = {
                provider: "openai",
                name: "main",
                modelId: "gpt-4.1-mini",
                contextWindowTokens: 128_000,
                maxOutputTokens: 8192,
                inputEstimator: { kind: "character-v1" },
            };
            root.alignModelBinding(resolved);
            assert.equal(root.modelBinding.current().selection.name, "main");

            assert.throws(
                () => root.alignModelBinding({ ...resolved, name: "missing" }),
                (error: unknown) => {
                    assert.ok(error instanceof LLMConfigurationError);
                    assert.match(error.message, /Unknown provider connection "openai\/missing"/);
                    return true;
                },
                "连接不存在必须阻断",
            );
            assert.throws(
                () => root.alignModelBinding({ ...resolved, modelId: "gpt-5" }),
                (error: unknown) => {
                    assert.ok(error instanceof LLMConfigurationError);
                    assert.match(error.message, /does not declare model "gpt-5"/);
                    return true;
                },
                "模型未在该连接声明必须阻断",
            );
            const noName = { ...resolved } as Record<string, unknown>;
            delete noName["name"];
            assert.throws(
                () => root.alignModelBinding(noName as unknown as GoalModelSelection),
                (error: unknown) => {
                    assert.ok(error instanceof ModelBindingUnavailableError);
                    assert.match(error.message, /names no provider connection/);
                    return true;
                },
                "缺少连接名必须阻断",
            );
            assert.throws(
                () => root.alignModelBinding({ ...resolved, protocol: "anthropic-messages" }),
                (error: unknown) => {
                    assert.ok(error instanceof LLMConfigurationError);
                    assert.match(error.message, /Recorded protocol "anthropic-messages" is unavailable/);
                    return true;
                },
                "记录协议与该家族 wire 协议不一致必须阻断",
            );
            assert.equal(root.modelBinding.current().selection.name, "main", "阻断后保留原绑定");
        } finally {
            await root.resources.closeAll().catch(() => undefined);
        }
    });
});

test("快照引用的连接不可解析时，恢复推进被阻断且不回退启动连接", async () => {
    await withHome(async (home) => {
        await writeFile(join(home, "settings.json"), settingsText, { encoding: "utf8", mode: 0o600 });
    }, async (home, workspace, dataDirectory) => {
        const root = await createCompositionRoot({
            cwd: workspace,
            dataDirectory,
            env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
            profile: agentProfile,
            toolPolicy: createDefaultToolPolicy(),
        });
        try {
            const goal = createGoal({
                ...currentProtocols,
                id: "goal-missing-connection",
                intent: "Restore a Goal whose connection is gone",
                promptBundleVersion: 1,
                profile: root.profile,
                runId: "run-missing-connection",
                modelSelection: {
                    provider: "openai",
                    name: "retired",
                    modelId: "gpt-4.1-mini",
                    contextWindowTokens: 128_000,
                    maxOutputTokens: 8192,
                    inputEstimator: { kind: "character-v1" },
                },
            });
            await root.store.save(goal);

            const resumed = await root.sessions.sendSessionInput(goal.id, {
                kind: "resume",
                inputId: "input-missing-connection",
                runId: goal.state.run.id,
                commitRevision: goal.state.commitRevision ?? 0,
            });
            assert.equal(resumed.ok, true, JSON.stringify(resumed));
            await new Promise<void>((resolve) => setTimeout(resolve, 200));

            const recovered = await root.workspaceGoalStore.restore(goal.id);
            assert.ok(recovered);
            assert.equal(recovered.state.modelSelection?.name, "retired", "阻断不得改写快照中的选择");
            assert.equal(
                recovered.state.run.status !== "completed" && recovered.state.run.status !== "cancelled",
                true,
                "阻断后 Run 保持可恢复状态",
            );
            assert.equal(root.modelBinding.current().selection.name, "main", "阻断不得回退到启动连接");
        } finally {
            await root.resources.closeAll().catch(() => undefined);
        }
    });
});

test("恢复时按连接名从设置文件解析凭据，不使用启动连接的凭据", async () => {
    const settingsWithTwoConnections = `{
  "providers": {
    "openai": {
      "primary": {
        "apiKey": "sk-primary",
        "models": [{ "id": "gpt-4.1-mini", "contextWindow": 128000, "maxOutputTokens": 8192 }]
      },
      "backup": {
        "apiKey": "sk-backup",
        "models": [{ "id": "gpt-4.1", "contextWindow": 128000, "maxOutputTokens": 8192 }]
      }
    }
  },
  "selection": { "family": "openai", "name": "primary", "model": "gpt-4.1-mini" }
}
`;
    await withHome(async (home) => {
        await writeFile(join(home, "settings.json"), settingsWithTwoConnections, { encoding: "utf8", mode: 0o600 });
    }, async (home, workspace, dataDirectory) => {
        const originalFetch = globalThis.fetch;
        let captured: Headers | undefined;
        const root = await createCompositionRoot({
            cwd: workspace,
            dataDirectory,
            env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
            profile: agentProfile,
            toolPolicy: createDefaultToolPolicy(),
        });
        try {
            assert.equal(root.defaultModelSelection!.name, "primary");
            const goal = createGoal({
                ...currentProtocols,
                id: "goal-named-connection",
                intent: "Restore a Goal bound to the backup connection",
                promptBundleVersion: 1,
                profile: root.profile,
                runId: "run-named-connection",
                modelSelection: {
                    provider: "openai",
                    name: "backup",
                    modelId: "gpt-4.1",
                    contextWindowTokens: 128_000,
                    maxOutputTokens: 8192,
                    inputEstimator: { kind: "character-v1" },
                },
            });
            await root.store.save(goal);

            globalThis.fetch = async (_input, init) => {
                captured = new Headers(init?.headers);
                throw new Error("Blocked test transport after request capture");
            };
            const resumed = await root.sessions.sendSessionInput(goal.id, {
                kind: "resume",
                inputId: "input-named-connection",
                runId: goal.state.run.id,
                commitRevision: goal.state.commitRevision ?? 0,
            });
            assert.equal(resumed.ok, true, JSON.stringify(resumed));
            const deadline = Date.now() + 5_000;
            while (captured === undefined && Date.now() < deadline) {
                await new Promise<void>((resolve) => setTimeout(resolve, 20));
            }
            assert.ok(captured !== undefined, "恢复必须按连接名发起模型请求");
            assert.equal(captured.get("authorization"), "Bearer sk-backup", "凭据必须来自选择引用的连接");
            assert.equal(root.modelBinding.current().selection.name, "backup", "恢复后绑定记录连接名");
            for (let attempt = 0; attempt < 250 && root.sessions.activeGoal !== undefined; attempt += 1) {
                await new Promise<void>((resolve) => setTimeout(resolve, 20));
            }
        } finally {
            globalThis.fetch = originalFetch;
            await root.resources.closeAll().catch(() => undefined);
        }
    });
});
