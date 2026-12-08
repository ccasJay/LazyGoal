import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createCompositionRoot } from "../src/composition-root";
import {
    createRuntimeComposition,
    type RuntimeComposition,
} from "../src/runtime/index";

interface ScopedHome {
    readonly home: string;
    readonly workspace: string;
    readonly settingsFile: string;
    readonly env: NodeJS.ProcessEnv;
    cleanup(): Promise<void>;
}

async function createScopedHome(settings: string): Promise<ScopedHome> {
    const rootDirectory = await mkdtemp(join(tmpdir(), "lazygoal-settings-reload-"));
    const home = join(rootDirectory, "home");
    const workspace = join(rootDirectory, "workspace");
    await Promise.all([
        mkdir(home, { recursive: true }),
        mkdir(workspace, { recursive: true }),
    ]);
    const settingsFile = join(home, "settings.json");
    await writeFile(settingsFile, settings, "utf8");
    return {
        home,
        workspace,
        settingsFile,
        env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
        cleanup: async () => { await rm(rootDirectory, { recursive: true, force: true }); },
    };
}

function settingsText(connection: string, model: string): string {
    return `{
  "providers": {
    "openai": {
      "${connection}": {
        "apiKey": "sk-test-${connection}",
        "models": [{ "id": "${model}", "contextWindow": 128000, "maxOutputTokens": 8192 }]
      }
    }
  }
}
`;
}

async function waitFor<T>(
    read: () => T,
    predicate: (value: T) => boolean,
    message: string,
): Promise<T> {
    const deadline = Date.now() + 3_000;
    for (;;) {
        const value = read();
        if (predicate(value)) return value;
        if (Date.now() >= deadline) throw new Error(message);
        await new Promise(resolve => setTimeout(resolve, 25));
    }
}

async function closeRuntime(runtime: RuntimeComposition | undefined): Promise<void> {
    if (runtime === undefined) return;
    await runtime.resources.closeAll().catch(() => undefined);
}

test("设置文件被外部修改后，完整解析成功才替换解析视图", async () => {
    const scoped = await createScopedHome(settingsText("primary", "gpt-4o-mini"));
    let runtime: RuntimeComposition | undefined;
    try {
        runtime = await createCompositionRoot({ cwd: scoped.workspace, env: scoped.env, allowUnconfiguredModels: true });
        assert.deepEqual(runtime.providerDeclarations().map(item => item.provider), ["primary"]);
        assert.equal(runtime.settingsDiagnostics(), undefined);
        assert.equal(runtime.defaultModelSelection, undefined);
        runtime.alignModelBinding({
            provider: "openai", name: "primary", modelId: "gpt-4o-mini", contextWindowTokens: 128_000,
            maxOutputTokens: 8192, inputEstimator: { kind: "character-v1" },
        });
        const activeBinding = runtime.modelBinding.current();

        await writeFile(scoped.settingsFile, settingsText("secondary", "gpt-4.1-mini"), "utf8");

        await runtime.refreshSettings();
        const declarations = runtime.providerDeclarations();
        assert.deepEqual(declarations.map(item => item.provider), ["secondary"]);
        assert.equal(declarations[0]?.models[0]?.id, "gpt-4.1-mini");
        assert.equal(runtime.settingsDiagnostics(), undefined);
        assert.equal(runtime.hasProviderFamily("openai"), true);
        assert.equal(runtime.defaultModelSelection, undefined, "重载不应给新 Goal 指派未选择的模型");
        assert.equal(runtime.modelBinding.current(), activeBinding, "已发布的绑定不得随热加载改动");
        const config = runtime.resolveConnectionSelection({
            family: "openai", name: "secondary", modelId: "gpt-4.1-mini",
        });
        assert.equal(config.provider, "secondary");
        assert.equal(config.apiKey, "sk-test-secondary");
        const models = await runtime.modelCatalog.list(config, {
            fetch: async () => Response.json({ data: [{ id: "gpt-4.1-mini" }] }),
            requireTokenCapacity: true,
        });
        assert.deepEqual(models.map(model => [model.id, model.contextWindowTokens, model.selectable]), [
            ["gpt-4.1-mini", 128_000, true],
        ]);
        const catalog = runtime.modelCatalog;
        await runtime.refreshSettings();
        assert.equal(runtime.modelCatalog, catalog, "相同磁盘版本不重建目录");
    } finally {
        await closeRuntime(runtime);
        await scoped.cleanup();
    }
});

test("语法错误保留上一版解析视图并暴露行列诊断，且不回写文件", async () => {
    const scoped = await createScopedHome(settingsText("primary", "gpt-4o-mini"));
    let runtime: RuntimeComposition | undefined;
    try {
        runtime = await createRuntimeComposition({ cwd: scoped.workspace, env: scoped.env, allowUnconfiguredModels: true });
        const broken = '{ "providers": {\n  "openai": {\n';
        await writeFile(scoped.settingsFile, broken, "utf8");

        const diagnostics = await waitFor(
            () => runtime!.settingsDiagnostics(),
            value => value !== undefined && value.length > 0,
            "热加载没有暴露语法错误诊断",
        );
        assert.ok(diagnostics !== undefined);
        for (const diagnostic of diagnostics) {
            assert.match(diagnostic.path, /^\d+:\d+$/, "语法错误诊断应带行列位置");
            assert.ok(diagnostic.message.length > 0);
        }
        assert.deepEqual(runtime.providerDeclarations().map(item => item.provider), ["primary"]);
        assert.equal(runtime.providerDeclarations()[0]?.models[0]?.id, "gpt-4o-mini");
        assert.equal(await readFile(scoped.settingsFile, "utf8"), broken, "解析失败不得回写文件");
        assert.equal(runtime.hasProviderFamily("openai"), true);

        await writeFile(scoped.settingsFile, settingsText("recovered", "gpt-4o"), "utf8");
        await waitFor(
            () => runtime!.settingsDiagnostics(),
            value => value === undefined,
            "成功重载后诊断没有清空",
        );
        assert.deepEqual(runtime.providerDeclarations().map(item => item.provider), ["recovered"]);
    } finally {
        await closeRuntime(runtime);
        await scoped.cleanup();
    }
});

test("结构非法时按字段路径暴露诊断", async () => {
    const scoped = await createScopedHome(settingsText("primary", "gpt-4o-mini"));
    let runtime: RuntimeComposition | undefined;
    try {
        runtime = await createRuntimeComposition({ cwd: scoped.workspace, env: scoped.env, allowUnconfiguredModels: true });
        await writeFile(
            scoped.settingsFile,
            `{
  "providers": {
    "openai": {
      "primary": {
        "apiKey": "sk-test-primary",
        "models": [{ "id": "gpt-4o-mini", "contextWindow": 128000 }]
      }
    }
  },
  "unexpectedSetting": true
}
`,
            "utf8",
        );

        const diagnostics = await waitFor(
            () => runtime!.settingsDiagnostics(),
            value => value !== undefined
                && value.some(item => item.path === "unexpectedSetting"),
            "热加载没有暴露未知字段的字段路径",
        );
        assert.ok(diagnostics !== undefined);
        assert.deepEqual(runtime.providerDeclarations().map(item => item.provider), ["primary"]);
    } finally {
        await closeRuntime(runtime);
        await scoped.cleanup();
    }
});

test("注入适配器时不监视设置文件，也不读取 Home", async () => {
    const scoped = await createScopedHome('{ "providers": {');
    let runtime: RuntimeComposition | undefined;
    try {
        runtime = await createRuntimeComposition({
            cwd: scoped.workspace,
            env: scoped.env,
            adapter: {
                async generate(): Promise<never> {
                    throw new Error("热加载用例不应调用模型");
                },
            },
        });
        assert.equal(runtime.settingsDiagnostics(), undefined);
        assert.deepEqual(runtime.providerDeclarations(), []);

        await writeFile(scoped.settingsFile, settingsText("late", "gpt-4o"), "utf8");
        await new Promise(resolve => setTimeout(resolve, 600));

        assert.equal(runtime.settingsDiagnostics(), undefined);
        assert.deepEqual(runtime.providerDeclarations(), []);
    } finally {
        await closeRuntime(runtime);
        await scoped.cleanup();
    }
});
