import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogSource, LLMConfig, LlmModelDescriptor, ModelDiscoveryConnection } from "../../llm-core/src/index";
import { ModelCatalogError } from "../../llm-core/src/index";
import {
    createLlmModelCatalog,
    determineSelectability,
    sortModelDescriptors,
} from "../src/index";

const OPENAI_CONFIG: LLMConfig = {
    provider: "openai",
    model: "gpt-4o",
    apiKey: "test-key",
};

function source(overrides: Partial<CatalogSource> = {}): CatalogSource {
    return {
        provider: "openai",
        protocol: "chat-completions",
        staticModels: [{
            id: "gpt-4o",
            displayName: "GPT-4o",
            contextWindowTokens: 128_000,
            maxOutputTokens: 16_384,
        }],
        ...overrides,
    };
}

test("在线 ID 决定可用集合，静态元数据补全缺失字段", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            discover: async () => [
                { id: "gpt-4o" },
                { id: "gpt-4.1", displayName: "GPT-4.1", contextWindowTokens: 1_000_000, maxOutputTokens: 32_000 },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    assert.deepEqual(models.map(model => model.id), ["gpt-4o", "gpt-4.1"]);
    const merged = models.find(model => model.id === "gpt-4o");
    assert.equal(merged?.displayName, "GPT-4o");
    assert.equal(merged?.contextWindowTokens, 128_000);
    assert.equal(merged?.availabilitySource, "live");
    assert.equal(merged?.metadataSource, "catalog");
    assert.equal(merged?.protocol, "chat-completions");
});

test("声明保留静态模型的来源在在线成功时追加未在线模型", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            provider: "openai-compatible",
            staticModels: [{
                id: "gateway-model",
                displayName: "Gateway Model",
                contextWindowTokens: 64_000,
                maxOutputTokens: 8_000,
            }],
            includeStaticModelsWhenLive: true,
            discover: async () => [{ id: "live-model" }],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list({
        provider: "openai-compatible",
        model: "gateway-model",
        apiKey: "test-key",
        baseURL: "https://gateway.example.test/v1",
    });
    assert.deepEqual(models.map(model => model.id).sort(), ["gateway-model", "live-model"]);
    const configured = models.find(model => model.id === "gateway-model");
    assert.equal(configured?.availabilitySource, "configured");
    assert.equal(configured?.metadataSource, "configured");
    assert.equal(configured?.selectable, true);
});

test("未声明保留静态模型的来源仍以在线 ID 集合为准", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [{ id: "gpt-4o" }, { id: "gpt-3.5" }],
            discover: async () => [{ id: "gpt-4o" }],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    assert.deepEqual(models.map(model => model.id), ["gpt-4o"]);
});

test("在线重复 ID 去重且当前模型排在首位", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [],
            discover: async () => [{ id: "b" }, { id: "a" }, { id: "b" }],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list({ ...OPENAI_CONFIG, model: "b" });
    assert.deepEqual(models.map(model => model.id), ["b", "a"]);
});

test("允许降级的故障回退到静态目录，鉴权与协议错误直接抛出", async () => {
    for (const kind of ["timeout", "unavailable", "unsupported"] as const) {
        const catalog = createLlmModelCatalog({
            sources: [source({ discover: async () => { throw new ModelCatalogError(kind, "degradable"); } })],
            isProtocolImplemented: () => true,
        });
        const models = await catalog.list(OPENAI_CONFIG);
        assert.equal(models[0]?.availabilitySource, "catalog", kind);
    }
    for (const kind of ["authentication", "permission", "protocol", "cancelled"] as const) {
        const catalog = createLlmModelCatalog({
            sources: [source({ discover: async () => { throw new ModelCatalogError(kind, "fatal"); } })],
            isProtocolImplemented: () => true,
        });
        await assert.rejects(catalog.list(OPENAI_CONFIG), (error: unknown) => error instanceof ModelCatalogError && error.kind === kind);
    }
});

test("未提供发现函数或静态目录为空时使用配置回退", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({ provider: "openai-compatible", staticModels: [] })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list({
        provider: "openai-compatible",
        model: "gateway-model",
        apiKey: "test-key",
        baseURL: "https://gateway.example.test/v1",
        contextWindowTokens: 64_000,
        maxOutputTokens: 8_192,
    });
    assert.equal(models.length, 1);
    assert.equal(models[0]?.id, "gateway-model");
    assert.equal(models[0]?.availabilitySource, "configured");
    assert.equal(models[0]?.selectable, true);
});

test("协议未实现时所有模型不可选", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source()],
        isProtocolImplemented: () => false,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    assert.equal(models[0]?.selectable, false);
    assert.match(models[0]?.unavailableReason ?? "", /protocol/i);
});

test("没有登记目录来源的供应商明确失败", async () => {
    const catalog = createLlmModelCatalog({ sources: [], isProtocolImplemented: () => true });
    await assert.rejects(catalog.list(OPENAI_CONFIG), (error: unknown) =>
        error instanceof ModelCatalogError && error.kind === "unsupported");
});

test("可选性判定覆盖非文本、工具缺失、容量与预算条件", () => {
    assert.deepEqual(determineSelectability({ id: "gpt-4o", protocolImplemented: true, requireTokenCapacity: false }), {
        selectable: true,
    });
    assert.equal(determineSelectability({
        id: "text-embedding-3", protocolImplemented: true, requireTokenCapacity: false,
    }).selectable, false);
    assert.equal(determineSelectability({
        id: "gpt-4o", protocolImplemented: true, supportsTools: false, requireTokenCapacity: false,
    }).selectable, false);
    assert.equal(determineSelectability({
        id: "gpt-4o", protocolImplemented: true, requireTokenCapacity: true,
    }).selectable, false);
    assert.equal(determineSelectability({
        id: "gpt-4o", protocolImplemented: true, contextWindowTokens: 128, maxOutputTokens: 128,
        requireTokenCapacity: false,
    }).selectable, false);
    assert.equal(determineSelectability({
        id: "gpt-4o", protocolImplemented: true, contextWindowTokens: 128, maxOutputTokens: 64,
        requireTokenCapacity: true,
    }).selectable, true);
});

test("排序保持当前项、可选性与名称顺序", () => {
    const descriptor = (id: string, selectable: boolean, displayName = id): LlmModelDescriptor => ({
        provider: "openai", id, displayName, protocol: "chat-completions",
        availabilitySource: "catalog", metadataSource: "catalog", selectable,
    });
    const sorted = sortModelDescriptors([
        descriptor("z", true), descriptor("b", false), descriptor("a", true), descriptor("current", false),
    ], "current");
    assert.deepEqual(sorted.map(model => model.id), ["current", "a", "z", "b"]);
});

test("OpenCode Go 要求在线模型具备容量元数据", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            provider: "opencode-go",
            staticModels: [],
            requireLiveCapacity: true,
            discover: async () => [{ id: "dynamic-model", isTextGeneration: true, supportsTools: true }],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list({ ...OPENAI_CONFIG, provider: "opencode-go", model: "dynamic-model" });
    assert.equal(models[0]?.selectable, false);
});

test("在线与静态能力事实共同决定可选性，并保留在线容量优先", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [{
                id: "chat-model",
                displayName: "Chat",
                contextWindowTokens: 128_000,
                maxOutputTokens: 16_384,
            }],
            discover: async () => [
                { id: "ocr-model", isTextGeneration: false, supportsTools: true },
                { id: "chat-model", contextWindowTokens: 200_000, supportsTools: true },
                { id: "no-tools", isTextGeneration: true, supportsTools: false },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list({ ...OPENAI_CONFIG, model: "chat-model" });
    const byId = new Map(models.map(model => [model.id, model]));
    assert.equal(byId.get("ocr-model")?.selectable, false);
    assert.equal(byId.get("ocr-model")?.unavailableReason, "Model does not support text generation.");
    assert.equal(byId.get("no-tools")?.selectable, false);
    assert.equal(byId.get("no-tools")?.unavailableReason, "Model does not support tool calls.");
    assert.equal(byId.get("chat-model")?.contextWindowTokens, 200_000);
    assert.equal(byId.get("chat-model")?.maxOutputTokens, 16_384);
});

test("静态声明的能力事实同样参与可选性判定", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [{ id: "static-no-tools", supportsTools: false }],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    assert.equal(models[0]?.selectable, false);
    assert.equal(models[0]?.unavailableReason, "Model does not support tool calls.");
});

test("发现入口按连接读取在线模型，无在线发现时返回静态模型", async () => {
    let received: ModelDiscoveryConnection | undefined;
    const catalog = createLlmModelCatalog({
        sources: [source({
            discover: async (connection) => {
                received = connection;
                return [{ id: "live-model" }];
            },
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.discover({ provider: "openai", apiKey: "test-key" });
    assert.deepEqual(received, { provider: "openai", apiKey: "test-key" });
    assert.deepEqual(models.map(model => model.id), ["live-model"]);

    const staticCatalog = createLlmModelCatalog({ sources: [source()], isProtocolImplemented: () => true });
    const staticModels = await staticCatalog.discover({ provider: "openai", apiKey: "test-key" });
    assert.deepEqual(staticModels.map(model => model.id), ["gpt-4o"]);
});

test("发现入口复用目录降级分类", async () => {
    for (const kind of ["timeout", "unavailable", "unsupported"] as const) {
        const catalog = createLlmModelCatalog({
            sources: [source({ discover: async () => { throw new ModelCatalogError(kind, "degradable"); } })],
            isProtocolImplemented: () => true,
        });
        const models = await catalog.discover({ provider: "openai", apiKey: "test-key" });
        assert.deepEqual(models.map(model => model.id), ["gpt-4o"], kind);
    }
    for (const kind of ["authentication", "permission", "protocol", "cancelled"] as const) {
        const catalog = createLlmModelCatalog({
            sources: [source({ discover: async () => { throw new ModelCatalogError(kind, "fatal"); } })],
            isProtocolImplemented: () => true,
        });
        await assert.rejects(catalog.discover({ provider: "openai", apiKey: "test-key" }), (error: unknown) =>
            error instanceof ModelCatalogError && error.kind === kind);
    }
    const missing = createLlmModelCatalog({ sources: [], isProtocolImplemented: () => true });
    await assert.rejects(missing.discover({ provider: "missing", apiKey: "test-key" }), (error: unknown) =>
        error instanceof ModelCatalogError && error.kind === "unsupported");
});
