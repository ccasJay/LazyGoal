import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { LegacySettingsLayoutError } from "../../../packages/config/src/index";
import { LLMConfigurationError } from "../../../packages/llm-core/src/index";
import { createCompositionRoot, createDefaultToolPolicy } from "../src/composition-root";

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
            assert.equal(root.defaultModelSelection.provider, "main");
            assert.equal(root.defaultModelSelection.modelId, "gpt-4.1-mini");
            assert.equal(root.defaultModelSelection.profileId, undefined, "受管档案已删除，默认选择不携带档案标识");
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
