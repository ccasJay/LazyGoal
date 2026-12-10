import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogSource, LLMConfig, LlmModelDescriptor, ModelDiscoveryConnection } from "../../llm-core/src/index";
import { ModelCatalogError } from "../../llm-core/src/index";
import {
    createLlmModelCatalog,
    determineSelectability,
    sortModelDescriptors,
} from "../src/index";
import type { LlmModelCatalog } from "../src/index";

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

    const reported = models.find(model => model.id === "gpt-4.1");
    assert.ok(reported !== undefined);
    assert.equal("reasoning" in reported, false);
    assert.equal("vision" in reported, false);
    assert.equal("supportsRequiredToolChoice" in reported, false);
});

test("声明保留静态模型的来源在在线成功时追加未在线模型", async () => {
    let received: ModelDiscoveryConnection | undefined;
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
            discover: async (connection) => {
                received = connection;
                return [{ id: "live-model" }];
            },
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list({
        provider: "openai-compatible",
        model: "gateway-model",
        apiKey: "test-key",
        baseURL: "https://gateway.example.test/v1",
    });
    assert.deepEqual(received, {
        provider: "openai-compatible",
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

test("保留静态模型的来源不会重复追加已在在线列表中的模型", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [
                { id: "live-model", displayName: "Live Static" },
                { id: "static-only", displayName: "Static Only" },
            ],
            includeStaticModelsWhenLive: true,
            discover: async () => [{ id: "live-model", displayName: "Live" }],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list({ ...OPENAI_CONFIG, model: "live-model" });
    assert.deepEqual(models.map(model => model.id), ["live-model", "static-only"]);
    assert.equal(models[0]?.displayName, "Live");
    assert.equal(models[0]?.availabilitySource, "live");
    assert.equal(models[1]?.availabilitySource, "configured");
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

test("在线重复 ID 保留首条记录", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [],
            discover: async () => [
                { id: "dup-model", displayName: "First" },
                { id: "dup-model", displayName: "Second", contextWindowTokens: 32_000 },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    assert.equal(models.length, 1);
    assert.equal(models[0]?.displayName, "First");
    assert.equal("contextWindowTokens" in (models[0] ?? {}), false);
});

test("在线显式 false 覆盖静态能力声明", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [
                {
                    id: "capability-model",
                    displayName: "Capability Model",
                    contextWindowTokens: 128_000,
                    maxOutputTokens: 8_000,
                    reasoning: true,
                    vision: true,
                    supportsTools: true,
                    supportsRequiredToolChoice: true,
                    isTextGeneration: true,
                },
                { id: "text-model", displayName: "Text Model", isTextGeneration: true },
            ],
            discover: async () => [
                {
                    id: "capability-model",
                    reasoning: false,
                    vision: false,
                    supportsTools: false,
                    supportsRequiredToolChoice: false,
                },
                { id: "text-model", isTextGeneration: false },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    const byId = new Map(models.map(model => [model.id, model]));
    const capability = byId.get("capability-model");
    assert.equal(capability?.reasoning, false);
    assert.equal(capability?.vision, false);
    assert.equal(capability?.supportsRequiredToolChoice, false);
    assert.equal(capability?.selectable, false);
    assert.equal(capability?.unavailableReason, "Model does not support tool calls.");
    assert.equal(byId.get("text-model")?.selectable, false);
    assert.equal(byId.get("text-model")?.unavailableReason, "Model does not support text generation.");
});

test("在线缺失的能力与容量事实由静态声明补全", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [{
                id: "static-facts",
                displayName: "Static Facts",
                contextWindowTokens: 128_000,
                maxOutputTokens: 8_000,
                reasoning: true,
                vision: true,
                supportsTools: true,
                supportsRequiredToolChoice: true,
                isTextGeneration: true,
            }],
            discover: async () => [{ id: "static-facts" }],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    const descriptor = models[0];
    assert.ok(descriptor !== undefined);
    assert.equal(descriptor.displayName, "Static Facts");
    assert.equal(descriptor.contextWindowTokens, 128_000);
    assert.equal(descriptor.maxOutputTokens, 8_000);
    assert.equal(descriptor.reasoning, true);
    assert.equal(descriptor.vision, true);
    assert.equal(descriptor.supportsRequiredToolChoice, true);
    assert.equal(descriptor.selectable, true);
});

test("metadataSource 按在线事实完整度分类", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [
                { id: "complete-live", displayName: "Static Complete", contextWindowTokens: 1_000, maxOutputTokens: 100 },
                { id: "capacity-only", displayName: "Static Capacity" },
                { id: "partial", displayName: "Static Partial" },
                { id: "catalog-only", displayName: "Catalog Only", contextWindowTokens: 128_000, maxOutputTokens: 8_000 },
            ],
            discover: async () => [
                {
                    id: "complete-live",
                    displayName: "Complete",
                    contextWindowTokens: 128_000,
                    maxOutputTokens: 8_000,
                    reasoning: true,
                    vision: true,
                    supportsTools: true,
                    supportsRequiredToolChoice: true,
                },
                { id: "capacity-only", displayName: "Capacity Only", contextWindowTokens: 64_000, maxOutputTokens: 4_000 },
                { id: "partial", supportsTools: true },
                { id: "name-only-live", displayName: "Name Only" },
                { id: "max-only-live", maxOutputTokens: 4_000 },
                {
                    id: "five-fields-live",
                    displayName: "Five Fields",
                    reasoning: true,
                    vision: true,
                    supportsTools: true,
                    supportsRequiredToolChoice: true,
                },
                { id: "catalog-only" },
                { id: "no-static-record" },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    const byId = new Map(models.map(model => [model.id, model]));
    assert.equal(byId.get("complete-live")?.metadataSource, "live");
    assert.equal(byId.get("capacity-only")?.metadataSource, "live");
    assert.equal(byId.get("five-fields-live")?.metadataSource, "live");
    assert.equal(byId.get("partial")?.metadataSource, "mixed");
    assert.equal(byId.get("name-only-live")?.metadataSource, "mixed");
    assert.equal(byId.get("max-only-live")?.metadataSource, "mixed");
    assert.equal(byId.get("catalog-only")?.metadataSource, "catalog");
    assert.equal(byId.get("no-static-record")?.metadataSource, "live");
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

/** 配置回退使用同一份连接配置，只替换其中的容量声明。 */
function configuredFallbackCatalog(): LlmModelCatalog {
    return createLlmModelCatalog({
        sources: [source({ provider: "openai-compatible", staticModels: [] })],
        isProtocolImplemented: () => true,
    });
}

const GATEWAY_CONFIG: LLMConfig = {
    provider: "openai-compatible",
    model: "gateway-model",
    apiKey: "test-key",
    baseURL: "https://gateway.example.test/v1",
};

test("配置回退缺少容量时按预算开关决定可选性并省略容量字段", async () => {
    const catalog = configuredFallbackCatalog();
    const relaxed = (await catalog.list(GATEWAY_CONFIG))[0];
    assert.ok(relaxed !== undefined);
    assert.equal(relaxed.selectable, true);
    assert.equal(relaxed.unavailableReason, undefined);
    assert.equal("contextWindowTokens" in relaxed, false);
    assert.equal("maxOutputTokens" in relaxed, false);
    assert.equal("reasoning" in relaxed, false);
    assert.equal("vision" in relaxed, false);

    const budgeted = (await catalog.list(GATEWAY_CONFIG, { requireTokenCapacity: true }))[0];
    assert.equal(budgeted?.selectable, false);
    assert.equal(budgeted?.unavailableReason, "Token budgeting requires context window capacity metadata.");
});

test("配置回退只有上下文窗口时预算要求因缺少输出容量拒绝", async () => {
    const catalog = configuredFallbackCatalog();
    const config: LLMConfig = { ...GATEWAY_CONFIG, contextWindowTokens: 64_000 };
    const relaxed = (await catalog.list(config))[0];
    assert.ok(relaxed !== undefined);
    assert.equal(relaxed.selectable, true);
    assert.equal(relaxed.contextWindowTokens, 64_000);
    assert.equal("maxOutputTokens" in relaxed, false);

    const budgeted = (await catalog.list(config, { requireTokenCapacity: true }))[0];
    assert.equal(budgeted?.selectable, false);
    assert.equal(budgeted?.unavailableReason, "Token budgeting requires max output token metadata.");
});

test("配置回退容量齐全时预算开关都接受，非法容量关系仍拒绝", async () => {
    const catalog = configuredFallbackCatalog();
    const config: LLMConfig = { ...GATEWAY_CONFIG, contextWindowTokens: 64_000, maxOutputTokens: 8_192 };
    for (const options of [undefined, { requireTokenCapacity: true }]) {
        const descriptor = (await catalog.list(config, options))[0];
        assert.ok(descriptor !== undefined);
        assert.equal(descriptor.selectable, true);
        assert.equal(descriptor.contextWindowTokens, 64_000);
        assert.equal(descriptor.maxOutputTokens, 8_192);
    }

    const inverted = (await catalog.list({ ...GATEWAY_CONFIG, contextWindowTokens: 8_192, maxOutputTokens: 8_192 }))[0];
    assert.equal(inverted?.selectable, false);
    assert.equal(inverted?.unavailableReason, "Max output tokens must be strictly less than context window.");
});

test("配置回退忽略非正或非整数容量", async () => {
    const catalog = configuredFallbackCatalog();
    const rejected = (await catalog.list({ ...GATEWAY_CONFIG, contextWindowTokens: 0, maxOutputTokens: 1.5 }))[0];
    assert.ok(rejected !== undefined);
    assert.equal("contextWindowTokens" in rejected, false);
    assert.equal("maxOutputTokens" in rejected, false);
    assert.equal(rejected.selectable, true);

    const minimal = (await catalog.list({ ...GATEWAY_CONFIG, contextWindowTokens: 2, maxOutputTokens: 1 }))[0];
    assert.equal(minimal?.contextWindowTokens, 2);
    assert.equal(minimal?.maxOutputTokens, 1);
    assert.equal(minimal?.selectable, true);
});

test("静态声明的容量按上下文窗口校验并裁剪", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [
                { id: "context-only", displayName: "Context Only", contextWindowTokens: 32_000 },
                { id: "wide-output", displayName: "Wide Output", contextWindowTokens: 100, maxOutputTokens: 500 },
                { id: "invalid-output", displayName: "Invalid Output", maxOutputTokens: 0 },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    const byId = new Map(models.map(model => [model.id, model]));
    const contextOnly = byId.get("context-only");
    assert.ok(contextOnly !== undefined);
    assert.equal(contextOnly.contextWindowTokens, 32_000);
    assert.equal("maxOutputTokens" in contextOnly, false);
    assert.equal(contextOnly.reasoning, false);
    assert.equal(contextOnly.vision, false);
    assert.equal(contextOnly.selectable, true);

    const wideOutput = byId.get("wide-output");
    assert.equal(wideOutput?.contextWindowTokens, 100);
    assert.equal(wideOutput?.maxOutputTokens, 99);
    assert.equal(wideOutput?.selectable, true);

    const invalidOutput = byId.get("invalid-output");
    assert.ok(invalidOutput !== undefined);
    assert.equal("maxOutputTokens" in invalidOutput, false);
    assert.equal(invalidOutput.selectable, true);
});

test("在线输出容量按上下文窗口裁剪", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [],
            discover: async () => [
                { id: "wide-output", contextWindowTokens: 100, maxOutputTokens: 500 },
                { id: "no-room", contextWindowTokens: 1, maxOutputTokens: 5 },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG);
    const byId = new Map(models.map(model => [model.id, model]));
    assert.equal(byId.get("wide-output")?.maxOutputTokens, 99);
    assert.equal(byId.get("wide-output")?.selectable, true);
    assert.equal(byId.get("no-room")?.maxOutputTokens, 0);
    assert.equal(byId.get("no-room")?.selectable, true);
});

test("在线容量边界按预算要求判定", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({
            staticModels: [
                { id: "zero-capacity", contextWindowTokens: 128_000, maxOutputTokens: 16_384 },
                { id: "zero-output", contextWindowTokens: 64_000, maxOutputTokens: 16_384 },
            ],
            discover: async () => [
                { id: "zero-capacity", contextWindowTokens: 0, maxOutputTokens: 0 },
                { id: "context-only-one", contextWindowTokens: 1 },
                { id: "zero-output", contextWindowTokens: 100, maxOutputTokens: 0 },
                { id: "minimal-output", contextWindowTokens: 100, maxOutputTokens: 1 },
            ],
        })],
        isProtocolImplemented: () => true,
    });
    const models = await catalog.list(OPENAI_CONFIG, { requireTokenCapacity: true });
    const byId = new Map(models.map(model => [model.id, model]));
    assert.equal(byId.get("zero-capacity")?.unavailableReason,
        "Token budgeting requires context window capacity metadata.");
    assert.equal(byId.get("context-only-one")?.unavailableReason,
        "Token budgeting requires max output token metadata.");
    assert.equal(byId.get("zero-output")?.unavailableReason,
        "Token budgeting requires max output token metadata.");
    assert.equal(byId.get("minimal-output")?.selectable, true);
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

function modelDescriptor(id: string, selectable: boolean, displayName = id): LlmModelDescriptor {
    return {
        provider: "openai", id, displayName, protocol: "chat-completions",
        availabilitySource: "catalog", metadataSource: "catalog", selectable,
    };
}

test("排序保持当前项、可选性与名称顺序", () => {
    const sorted = sortModelDescriptors([
        modelDescriptor("z", true), modelDescriptor("b", false), modelDescriptor("a", true), modelDescriptor("current", false),
    ], "current");
    assert.deepEqual(sorted.map(model => model.id), ["current", "a", "z", "b"]);
});

test("同名模型按标识排序", () => {
    const sorted = sortModelDescriptors([
        modelDescriptor("beta", true, "Shared Name"), modelDescriptor("alpha", true, "Shared Name"),
    ], "absent-model");
    assert.deepEqual(sorted.map(model => model.id), ["alpha", "beta"]);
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

test("已取消的查询在调用供应商前失败", async () => {
    let discoveries = 0;
    const catalog = createLlmModelCatalog({
        sources: [source({
            discover: async () => {
                discoveries += 1;
                return [];
            },
        })],
        isProtocolImplemented: () => true,
    });
    const controller = new AbortController();
    controller.abort();
    const cancelled = (error: unknown): boolean =>
        error instanceof ModelCatalogError && error.kind === "cancelled";
    await assert.rejects(catalog.list(OPENAI_CONFIG, { signal: controller.signal }), cancelled);
    await assert.rejects(
        catalog.discover({ provider: "openai", apiKey: "test-key" }, { signal: controller.signal }),
        cancelled,
    );
    assert.equal(discoveries, 0);
});

test("非目录异常原样抛出且不回退", async () => {
    const failure = new Error("discovery failed");
    const catalog = createLlmModelCatalog({
        sources: [source({
            discover: async () => {
                throw failure;
            },
        })],
        isProtocolImplemented: () => true,
    });
    await assert.rejects(catalog.list(OPENAI_CONFIG), (error: unknown) => error === failure);
    await assert.rejects(
        catalog.discover({ provider: "openai", apiKey: "test-key" }),
        (error: unknown) => error === failure,
    );
});

test("在线空列表视为成功，不回退静态目录", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({ discover: async () => [] })],
        isProtocolImplemented: () => true,
    });
    assert.deepEqual(await catalog.list(OPENAI_CONFIG), []);
});

test("首轮自动推荐要求文本与工具两项都明确支持", async () => {
    const catalog = createLlmModelCatalog({
        sources: [source({ discover: async () => [
            { id: "chat", isTextGeneration: true, supportsTools: true },
            { id: "unknown", supportsTools: true },
            { id: "audio", isTextGeneration: false, supportsTools: true },
        ] })], isProtocolImplemented: () => true,
    });
    const options = new Map((await catalog.list(OPENAI_CONFIG)).map(model => [model.id, model]));
    assert.equal(options.get("chat")?.agentCapabilitiesConfirmed, true);
    assert.equal(options.get("unknown")?.agentCapabilitiesConfirmed, undefined);
    assert.equal(options.get("audio")?.agentCapabilitiesConfirmed, undefined);
    assert.equal(options.get("audio")?.selectable, false);
});
