import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
    LegacySettingsLayoutError,
    loadContextConfig,
    loadGepaModelConfigs,
    loadReflectionRuntimeConfig,
    loadRuntimeConfig,
    readLLMConfig,
    resolveLazyGoalHomePaths,
    SettingsConfigurationError,
    type LazyGoalHomePaths,
} from "../src/index";
import { LLMConfigurationError } from "../../llm-core/src/index";

const SETTINGS = `{
  // 手写注释
  "providers": {
    "openai": {
      "main": {
        "apiKey": "sk-openai",
        "models": [
          { "id": "gpt-4o-mini", "contextWindow": 128000, "maxOutputTokens": 16384 },
          { "id": "gpt-4o", "contextWindow": 128000, "maxOutputTokens": 16384 }
        ]
      }
    }
  },
  "selection": { "family": "openai", "name": "main", "model": "gpt-4o-mini" },
  "context": { "epochLimitTokens": 96000, "compactThresholdPercent": 70 },
  "executionMode": "plan",
  "workspace": { "root": "/tmp/workspace" }
}
`;

async function withHome(run: (homePaths: LazyGoalHomePaths) => Promise<void>): Promise<void> {
    const tempDir = await mkdtemp(join(tmpdir(), "lazygoal-settings-loader-"));
    try {
        const homePaths = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: tempDir });
        await mkdir(homePaths.homeDirectory, { recursive: true });
        await run(homePaths);
    } finally {
        await rm(tempDir, { recursive: true, force: true });
    }
}

test("loadRuntimeConfig 用明确的模型坐标解析连接与其余小节", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, SETTINGS);

        const config = await loadRuntimeConfig({ homePaths, cliArgs: { provider: "main", model: "gpt-4o-mini" } });

        assert.equal(config.llm!.provider, "main");
        assert.equal(config.llm!.model, "gpt-4o-mini");
        assert.equal(config.llm!.apiKey, "sk-openai");
        assert.equal(config.llm!.contextWindowTokens, 128_000);
        assert.equal(config.llm!.maxOutputTokens, 16_384);
        assert.equal(config.providers?.[0]?.family, "openai");
        assert.equal(config.providers?.[0]?.models.length, 2);
        assert.deepEqual(config.context, { epochLimitTokens: 96_000, compactThresholdPercent: 70 });
        assert.deepEqual(config.tui, { executionMode: "plan" });
        assert.equal(config.workspaceRoot, "/tmp/workspace");
    });
});

test("旧 Home 选型只供 GEPA 使用，普通调用应提供完整模型坐标", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, SETTINGS);
        const catalog = await loadRuntimeConfig({ homePaths, allowMissingSelection: true });
        assert.equal(catalog.llm, undefined);
        assert.equal(catalog.providers?.[0]?.models.length, 2);
        await assert.rejects(loadRuntimeConfig({ homePaths }), LLMConfigurationError);
        await assert.rejects(loadRuntimeConfig({ homePaths, cliArgs: { provider: "main" } }), LLMConfigurationError);
    });
});

test("loadRuntimeConfig 的模型覆盖只影响本次进程，不改写设置文件", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, SETTINGS);
        const original = await readFile(homePaths.settingsFile, "utf-8");

        const overridden = await loadRuntimeConfig({ homePaths, cliArgs: { provider: "main", model: "gpt-4o" } });

        assert.equal(overridden.llm!.model, "gpt-4o");
        assert.equal(await readFile(homePaths.settingsFile, "utf-8"), original);
    });
});

test("loadRuntimeConfig 在缺少设置文件时给出可执行的初始化指引", async () => {
    await withHome(async (homePaths) => {
        await assert.rejects(
            loadRuntimeConfig({ homePaths }),
            (error: unknown) => error instanceof LLMConfigurationError
                && /settings\.json/.test(error.message),
        );
    });
});

test("loadRuntimeConfig 拒绝未知供应商家族", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, `{
  "providers": { "mystery": { "main": { "apiKey": "sk-test", "models": [{ "id": "model", "contextWindow": 1024 }] } } },
  "selection": { "family": "mystery", "name": "main", "model": "model" }
}
`);

        await assert.rejects(
            loadRuntimeConfig({ homePaths, knownProviderFamilies: ["openai", "openai-compatible"] }),
            (error: unknown) => error instanceof SettingsConfigurationError
                && error.issues.some(issue => issue.path === "providers.mystery" && /registered families/.test(issue.message)),
        );
    });
});

test("自定义连接靠声明完成接入，输出上限可省略", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, `{
  "providers": {
    "openai-compatible": {
      "mistral": {
        "apiKey": "sk-mistral",
        "baseUrl": "https://gateway.example.test/v1",
        "models": [
          { "id": "mistral-large-latest", "displayName": "Mistral Large", "contextWindow": 131072, "tools": true, "nativeStructuredOutput": false },
          { "id": "deepseek-v4-1-flash-1017", "contextWindow": 1000000 }
        ]
      }
    }
  },
  "selection": { "family": "openai-compatible", "name": "mistral", "model": "mistral-large-latest" }
}
`);

        const config = await loadRuntimeConfig({ homePaths, knownProviderFamilies: ["openai-compatible"],
            cliArgs: { provider: "mistral", model: "mistral-large-latest" },
        });

        assert.equal(config.llm!.provider, "mistral");
        assert.equal(config.llm!.baseURL, "https://gateway.example.test/v1");
        assert.equal(config.llm!.apiKey, "sk-mistral");
        assert.equal(config.llm!.nativeStructuredOutput, false);
        assert.equal(config.llm!.maxOutputTokens, undefined);
        assert.equal(config.providers?.[0]?.models[0]?.displayName, "Mistral Large");
        assert.equal(config.providers?.[0]?.models[1]?.displayName, "deepseek-v4-1-flash-1017");
    });
});

test("设置文件结构错误在加载期一次报告", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, `{
  "providers": {
    "openai": {
      "main": {
        "apiKey": "sk-openai",
        "extra": true,
        "models": [
          { "id": "dup", "contextWindow": 1024, "maxOutputTokens": 4096 },
          { "id": "dup", "contextWindow": 1024 }
        ]
      },
      "mainCopy": { "apiKey": "sk-openai-2", "models": [{ "id": "m", "contextWindow": 0 }] }
    },
    "anthropic": {
      "main": { "apiKey": "sk-anthropic", "models": [] }
    }
  },
  "selection": { "family": "openai", "name": "main", "model": "missing" }
}
`);

        await assert.rejects(
            loadRuntimeConfig({ homePaths, knownProviderFamilies: ["openai", "anthropic"] }),
            (error: unknown) => {
                assert.ok(error instanceof SettingsConfigurationError);
                const paths = error.issues.map(issue => issue.path);
                assert.ok(paths.includes("providers.openai.main.extra"));
                assert.ok(paths.includes("providers.openai.main.models[0].maxOutputTokens"));
                assert.ok(paths.includes("providers.openai.main.models[1].id"));
                assert.ok(paths.includes("providers.openai.mainCopy.models[0].contextWindow"));
                assert.ok(paths.includes("providers.anthropic.main"));
                assert.ok(paths.includes("selection.model"));
                return true;
            },
        );
    });
});

test("loadGepaModelConfigs 用独立连接隔离双模型凭据与身份", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, `{
  "providers": {
    "openai": {
      "main": { "apiKey": "sk-working", "models": [{ "id": "gpt-4o", "contextWindow": 128000 }] },
      "reflect": { "apiKey": "sk-reflection", "models": [{ "id": "gpt-4o", "contextWindow": 128000 }] }
    }
  },
  "selection": { "family": "openai", "name": "main", "model": "gpt-4o" },
  "gepa": { "reflection": { "family": "openai", "name": "reflect", "model": "gpt-4o" } }
}
`);

        const configs = await loadGepaModelConfigs({ homePaths });

        assert.equal(configs.working.apiKey, "sk-working");
        assert.equal(configs.reflection.apiKey, "sk-reflection");
        assert.equal(configs.workingProfileName, "openai/main");
        assert.equal(configs.reflectionProfileName, "openai/reflect");
    });
});

test("loadReflectionRuntimeConfig 在未声明或与 Working 重合时失败", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, `{
  "providers": { "openai": { "main": { "apiKey": "sk-main", "models": [{ "id": "gpt-4o", "contextWindow": 128000 }] } } },
  "selection": { "family": "openai", "name": "main", "model": "gpt-4o" }
}
`);
        await assert.rejects(
            loadReflectionRuntimeConfig({ homePaths }),
            (error: unknown) => error instanceof LLMConfigurationError && /reflection is not configured/.test(error.message),
        );

        await writeFile(homePaths.settingsFile, `{
  "providers": { "openai": { "main": { "apiKey": "sk-main", "models": [{ "id": "gpt-4o", "contextWindow": 128000 }] } } },
  "selection": { "family": "openai", "name": "main", "model": "gpt-4o" },
  "gepa": { "reflection": { "family": "openai", "name": "main", "model": "gpt-4o" } }
}
`);
        await assert.rejects(
            loadReflectionRuntimeConfig({ homePaths }),
            (error: unknown) => error instanceof LLMConfigurationError && /different connection or model/.test(error.message),
        );
    });
});

test("库级加载器不读取宿主环境变量，也不受无关 LLM_* 变量影响", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, SETTINGS);

        const config = await loadRuntimeConfig({
            homePaths,
            env: { LLM_PROVIDER: "deepseek", LLM_MODEL: "deepseek-chat", LLM_API_KEY: "sk-env" },
            cliArgs: { provider: "main", model: "gpt-4o-mini" },
        });

        assert.equal(config.llm!.provider, "main");
        assert.equal(config.llm!.apiKey, "sk-openai");
    });
});

test("loadContextConfig 只读同一份设置文件", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, SETTINGS);

        const context = await loadContextConfig({ homePaths });

        assert.deepEqual(context, { epochLimitTokens: 96_000, compactThresholdPercent: 70 });
    });
});

test("环境、设置与 GEPA 错误使用同一配置错误身份", () => {
    assert.throws(
        () => readLLMConfig({ LLM_PROVIDER: "openai", LLM_MODEL: "gpt-4o" }),
        (error: unknown) => error instanceof LLMConfigurationError,
    );
});

test("旧配置存在而 settings.json 缺失时失败并列出全部旧路径", async () => {
    await withHome(async (homePaths) => {
        await writeFile(join(homePaths.homeDirectory, "config.toml"), "[llm]\nprovider = \"main\"\n");
        await mkdir(join(homePaths.homeDirectory, "profiles"), { recursive: true });
        await writeFile(join(homePaths.homeDirectory, "profiles", "default.toml"), "[llm]\nprovider = \"main\"\n");
        await writeFile(join(homePaths.homeDirectory, "provider-profiles.json"), "{\"version\":1,\"profiles\":[]}\n");

        await assert.rejects(
            loadRuntimeConfig({ homePaths }),
            (error: unknown) => {
                assert.ok(error instanceof LegacySettingsLayoutError);
                assert.equal(error.code, "LEGACY_SETTINGS_LAYOUT");
                assert.equal(error.files.length, 3);
                assert.ok(error.files.some(file => file.endsWith("config.toml")));
                assert.ok(error.files.some(file => file.endsWith("provider-profiles.json")));
                assert.ok(error.files.some(file => file.endsWith("default.toml")));
                assert.match(error.message, /Nothing was migrated or deleted/);
                return true;
            },
        );

        assert.ok(existsSync(join(homePaths.homeDirectory, "config.toml")));
        assert.ok(existsSync(join(homePaths.homeDirectory, "provider-profiles.json")));
        assert.ok(existsSync(join(homePaths.homeDirectory, "profiles", "default.toml")));
        assert.equal(existsSync(homePaths.settingsFile), false);
    });
});

test("settings.json 存在时以它为准，旧文件不被读取也不被删除", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, SETTINGS);
        await writeFile(join(homePaths.homeDirectory, "config.toml"), "[llm]\nprovider = \"stale\"\n");

        const config = await loadRuntimeConfig({ homePaths, cliArgs: { provider: "main", model: "gpt-4o-mini" } });

        assert.equal(config.llm!.provider, "main");
        assert.ok(existsSync(join(homePaths.homeDirectory, "config.toml")));
    });
});

test("端点覆盖由注入的家族事实判定，未知家族与不可覆盖家族都被拒绝", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, `{
  "providers": {
    "anthropic": {
      "office": {
        "apiKey": "sk-anthropic",
        "baseUrl": "https://gateway.example.test",
        "models": [{ "id": "claude-sonnet-4-6", "contextWindow": 200000 }]
      }
    }
  },
  "selection": { "family": "anthropic", "name": "office", "model": "claude-sonnet-4-6" }
}
`);
        const acceptsEndpointOverride = (family: string): boolean => family === "openai" || family === "google";

        await assert.rejects(
            loadRuntimeConfig({ homePaths, knownProviderFamilies: ["anthropic"], acceptsEndpointOverride }),
            (error: unknown) => error instanceof SettingsConfigurationError
                && error.issues.some(issue => issue.path === "providers.anthropic.office.baseUrl"),
        );

        const allowed = await loadRuntimeConfig({
            homePaths,
            knownProviderFamilies: ["anthropic"],
            acceptsEndpointOverride: () => true,
            cliArgs: { provider: "office", model: "claude-sonnet-4-6" },
        });
        assert.equal(allowed.llm!.baseURL, "https://gateway.example.test");
    });
});

test("GEPA 身份由 family 与连接名组成，同一模型跨家族不混同", async () => {
    await withHome(async (homePaths) => {
        await writeFile(homePaths.settingsFile, `{
  "providers": {
    "openai": { "main": { "apiKey": "sk-main", "models": [{ "id": "shared-model", "contextWindow": 32768 }] } },
    "deepseek": { "mirror": { "apiKey": "sk-mirror", "models": [{ "id": "shared-model", "contextWindow": 32768 }] } }
  },
  "selection": { "family": "openai", "name": "main", "model": "shared-model" },
  "gepa": { "reflection": { "family": "deepseek", "name": "mirror", "model": "shared-model" } }
}
`);

        const configs = await loadGepaModelConfigs({ homePaths });

        assert.equal(configs.workingProfileName, "openai/main");
        assert.equal(configs.reflectionProfileName, "deepseek/mirror");
        assert.notEqual(configs.workingProfileName, configs.reflectionProfileName);
        assert.equal(configs.working.model, configs.reflection.model);
    });
});
