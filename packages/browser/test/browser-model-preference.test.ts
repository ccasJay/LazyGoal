import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveBrowserDraftModelCatalog, type BrowserModelSource } from "../src/index";

const models: readonly BrowserModelSource[] = [
    { provider: "openai", id: "configured", displayName: "Configured", availabilitySource: "configured", metadataSource: "configured", selectable: true },
    { provider: "openai", id: "remembered", displayName: "Remembered", availabilitySource: "live", metadataSource: "catalog", selectable: true },
];

const openaiSource = { provider: "openai", family: "openai", name: "main" } as const;

test("新 Goal 优先使用同来源的可选记忆模型", () => {
    const result = resolveBrowserDraftModelCatalog(openaiSource, "configured", { family: "openai", name: "main", modelId: "remembered" }, models);
    assert.equal(result.selected?.id, "remembered");
    assert.equal(result.catalog.currentModelId, "remembered");
    assert.equal(result.catalog.defaultModelNotice, undefined);
});

test("草稿目录投影携带连接名与来源维度", () => {
    const sources = [
        { name: "main", kind: "openai", label: "主账号", active: true },
        { name: "backup", kind: "openai", label: "备用", active: false },
    ] as const;
    const result = resolveBrowserDraftModelCatalog(
        { provider: "openai", family: "openai", name: "main", sources },
        "configured",
        { family: "openai", name: "main", modelId: "remembered" },
        models,
    );
    assert.equal(result.selected?.id, "remembered");
    assert.equal(result.catalog.name, "main");
    assert.deepEqual(result.catalog.sources, sources);
    assert.equal(result.catalog.defaultModelNotice, undefined);
});

test("来源改变或记忆模型不可用时展示原因并回到配置默认值", () => {
    for (const [preference, notice] of [
        [{ family: "openai", name: "backup", modelId: "remembered" }, "provider_changed"],
        [{ family: "anthropic", name: "main", modelId: "remembered" }, "provider_changed"],
        [{ family: "openai", name: "main", modelId: "missing" }, "model_unavailable"],
    ] as const) {
        const result = resolveBrowserDraftModelCatalog(openaiSource, "configured", preference, models);
        assert.equal(result.selected?.id, "configured");
        assert.equal(result.catalog.currentModelId, "configured");
        assert.equal(result.catalog.defaultModelNotice, notice);
    }
    const bootSource = { provider: "openai", family: "openai" } as const;
    const boot = resolveBrowserDraftModelCatalog(bootSource, "configured", { family: "openai", modelId: "remembered" }, models);
    assert.equal(boot.selected?.id, "remembered", "环境变量启动连接按 family 匹配偏好");
    assert.equal(boot.catalog.defaultModelNotice, undefined);

    const declaredSource = resolveBrowserDraftModelCatalog(
        openaiSource,
        "configured",
        { family: "openai", modelId: "remembered" },
        models,
    );
    assert.equal(declaredSource.selected?.id, "configured", "无连接名的偏好不匹配已命名的连接");
    assert.equal(declaredSource.catalog.defaultModelNotice, "provider_changed");

    const unavailable = resolveBrowserDraftModelCatalog(openaiSource, "configured", undefined, models.map((model) => ({ ...model, selectable: false })));
    assert.equal(unavailable.selected, undefined);
    assert.equal(unavailable.catalog.currentModelId, "configured");
});
