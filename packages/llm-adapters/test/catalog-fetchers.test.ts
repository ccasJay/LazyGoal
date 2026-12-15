import assert from "node:assert/strict";
import test from "node:test";

import { ModelCatalogError, type LLMConfig } from "../../llm-core/src/index.js";
import { createLlmModelCatalog } from "../../model-catalog/src/index";
import { DefaultProviderModelFetcher } from "../src/index";

const CANARY_API_KEY = "canary-secret-token-xyz987";

test("ProviderModelFetcher: OpenAI 正常拉取、默认与覆盖端点、认证头拼装与单页映射", async () => {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};

    const fakeFetch: typeof fetch = async (input, init) => {
        capturedUrl = String(input);
        capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
        return new Response(
            JSON.stringify({
                data: [
                    { id: "gpt-4o", object: "model" },
                    { id: "o3-mini", object: "model" },
                ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();

    // 1. 默认官方端点
    const config1: LLMConfig = {
        provider: "openai",
        model: "gpt-4o",
        apiKey: CANARY_API_KEY,
    };
    const result1 = await fetcher.fetchModels(config1, { fetch: fakeFetch });
    assert.equal(capturedUrl, "https://api.openai.com/v1/models");
    assert.equal(capturedHeaders["Authorization"], `Bearer ${CANARY_API_KEY}`);
    assert.deepEqual(result1, [{ id: "gpt-4o" }, { id: "o3-mini" }]);

    // 2. 自定义 baseURL
    const config2: LLMConfig = {
        provider: "openai",
        model: "gpt-4o",
        apiKey: CANARY_API_KEY,
        baseURL: "https://custom.openai.proxy/v1/",
    };
    await fetcher.fetchModels(config2, { fetch: fakeFetch });
    assert.equal(capturedUrl, "https://custom.openai.proxy/v1/models");
});

test("ProviderModelFetcher: Google 正常拉取、去除 models/ 前缀与两页分页遍历", async () => {
    const urls: string[] = [];
    const headersList: Record<string, string>[] = [];

    const fakeFetch: typeof fetch = async (input, init) => {
        const urlStr = String(input);
        urls.push(urlStr);
        headersList.push((init?.headers ?? {}) as Record<string, string>);

        const url = new URL(urlStr);
        const pageToken = url.searchParams.get("pageToken");

        if (!pageToken) {
            // 第 1 页
            return new Response(
                JSON.stringify({
                    models: [
                        {
                            name: "models/gemini-2.5-flash",
                            displayName: "Gemini 2.5 Flash",
                            inputTokenLimit: 1048576,
                            outputTokenLimit: 8192,
                            supportedGenerationMethods: ["generateContent", "countTokens"],
                        },
                    ],
                    nextPageToken: "token-page-2",
                }),
                { status: 200, headers: { "Content-Type": "application/json" } },
            );
        } else if (pageToken === "token-page-2") {
            // 第 2 页
            return new Response(
                JSON.stringify({
                    models: [
                        {
                            name: "models/gemini-2.5-pro",
                            displayName: "Gemini 2.5 Pro",
                            inputTokenLimit: 2097152,
                            outputTokenLimit: 65536,
                            supportedGenerationMethods: ["generateContent"],
                        },
                    ],
                }),
                { status: 200, headers: { "Content-Type": "application/json" } },
            );
        }

        throw new Error("Unexpected pageToken");
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "google",
        model: "gemini-2.5-flash",
        apiKey: CANARY_API_KEY,
    };

    const models = await fetcher.fetchModels(config, { fetch: fakeFetch });

    assert.equal(urls.length, 2);
    assert.equal(urls[0], "https://generativelanguage.googleapis.com/v1beta/models");
    assert.equal(urls[1], "https://generativelanguage.googleapis.com/v1beta/models?pageToken=token-page-2");
    assert.equal(headersList[0]?.["x-goog-api-key"], CANARY_API_KEY);
    assert.equal(headersList[1]?.["x-goog-api-key"], CANARY_API_KEY);

    assert.equal(models.length, 2);
    assert.equal(models[0]?.id, "gemini-2.5-flash");
    assert.equal(models[0]?.displayName, "Gemini 2.5 Flash");
    assert.equal(models[0]?.contextWindowTokens, 1048576);
    assert.equal(models[0]?.maxOutputTokens, 8192);
    assert.equal(models[0]?.isTextGeneration, true);

    assert.equal(models[1]?.id, "gemini-2.5-pro");
    assert.equal(models[1]?.contextWindowTokens, 2097152);
});

test("ProviderModelFetcher: Google 拒绝不前进的重复 pageToken", async () => {
    let callCount = 0;
    const fakeFetch: typeof fetch = async () => {
        callCount++;
        return new Response(
            JSON.stringify({
                models: [{ name: "models/gemini-1.5-flash" }],
                nextPageToken: "stuck-token",
            }),
            { status: 200 },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "google",
        model: "gemini-1.5-flash",
        apiKey: CANARY_API_KEY,
    };

    await assert.rejects(
        async () => {
            await fetcher.fetchModels(config, { fetch: fakeFetch });
        },
        (err: unknown) => {
            assert(err instanceof ModelCatalogError);
            assert.equal(err.kind, "protocol");
            assert.match(err.message, /non-advancing page token/);
            assert.doesNotMatch(err.message, new RegExp(CANARY_API_KEY));
            return true;
        },
    );
    assert.equal(callCount, 2);
});

test("ProviderModelFetcher: Anthropic 认证头、版本头与 cursor 分页遍历", async () => {
    const urls: string[] = [];
    const headersList: Record<string, string>[] = [];

    const fakeFetch: typeof fetch = async (input, init) => {
        const urlStr = String(input);
        urls.push(urlStr);
        headersList.push((init?.headers ?? {}) as Record<string, string>);

        const url = new URL(urlStr);
        const afterId = url.searchParams.get("after_id");

        if (!afterId) {
            return new Response(
                JSON.stringify({
                    data: [
                        { id: "claude-sonnet-4-5", display_name: "Claude Sonnet 4.5" },
                    ],
                    has_more: true,
                    last_id: "claude-sonnet-4-5",
                }),
                { status: 200 },
            );
        } else if (afterId === "claude-sonnet-4-5") {
            return new Response(
                JSON.stringify({
                    data: [
                        { id: "claude-haiku-4-5", display_name: "Claude Haiku 4.5" },
                    ],
                    has_more: false,
                }),
                { status: 200 },
            );
        }
        throw new Error("Unexpected after_id");
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "anthropic",
        model: "claude-sonnet-4-5",
        apiKey: CANARY_API_KEY,
    };

    const models = await fetcher.fetchModels(config, { fetch: fakeFetch });

    assert.equal(urls.length, 2);
    assert.equal(urls[0], "https://api.anthropic.com/v1/models");
    assert.equal(urls[1], "https://api.anthropic.com/v1/models?after_id=claude-sonnet-4-5");
    assert.equal(headersList[0]?.["x-api-key"], CANARY_API_KEY);
    assert.equal(headersList[0]?.["anthropic-version"], "2023-06-01");

    assert.equal(models.length, 2);
    assert.equal(models[0]?.id, "claude-sonnet-4-5");
    assert.equal(models[0]?.displayName, "Claude Sonnet 4.5");
    assert.equal(models[1]?.id, "claude-haiku-4-5");
});

test("ProviderModelFetcher: Anthropic 拒绝 has_more 为 true 但 last_id 不前进的 cursor", async () => {
    let callCount = 0;
    const fakeFetch: typeof fetch = async () => {
        callCount++;
        return new Response(
            JSON.stringify({
                data: [{ id: "claude-sonnet-4-5" }],
                has_more: true,
                last_id: "stuck-cursor",
            }),
            { status: 200 },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "anthropic",
        model: "claude-sonnet-4-5",
        apiKey: CANARY_API_KEY,
    };

    await assert.rejects(
        async () => {
            await fetcher.fetchModels(config, { fetch: fakeFetch });
        },
        (err: unknown) => {
            assert(err instanceof ModelCatalogError);
            assert.equal(err.kind, "protocol");
            assert.match(err.message, /non-advancing cursor/);
            return true;
        },
    );
    assert.equal(callCount, 2);
});

test("ProviderModelFetcher: OpenRouter 端点与富元数据映射（容量、输出上限、视觉能力）", async () => {
    let capturedUrl = "";
    let capturedAuth = "";

    const fakeFetch: typeof fetch = async (input, init) => {
        capturedUrl = String(input);
        capturedAuth = (init?.headers as Record<string, string>)?.["Authorization"] ?? "";
        return new Response(
            JSON.stringify({
                data: [
                    {
                        id: "anthropic/claude-3.5-sonnet",
                        name: "Claude 3.5 Sonnet",
                        context_length: 200000,
                        top_provider: {
                            max_completion_tokens: 8192,
                        },
                        architecture: {
                            modality: "text+image->text",
                        },
                    },
                    {
                        id: "stabilityai/stable-diffusion-xl",
                        name: "SDXL",
                        architecture: {
                            modality: "text->image",
                        },
                    },
                ],
            }),
            { status: 200 },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "openrouter",
        model: "anthropic/claude-3.5-sonnet",
        apiKey: CANARY_API_KEY,
    };

    const models = await fetcher.fetchModels(config, { fetch: fakeFetch });

    assert.equal(capturedUrl, "https://openrouter.ai/api/v1/models");
    assert.equal(capturedAuth, `Bearer ${CANARY_API_KEY}`);

    assert.equal(models.length, 2);
    const m1 = models[0]!;
    assert.equal(m1.id, "anthropic/claude-3.5-sonnet");
    assert.equal(m1.displayName, "Claude 3.5 Sonnet");
    assert.equal(m1.contextWindowTokens, 200000);
    assert.equal(m1.maxOutputTokens, 8192);
    assert.equal(m1.vision, true);
    assert.equal(m1.isTextGeneration, true);

    const m2 = models[1]!;
    assert.equal(m2.id, "stabilityai/stable-diffusion-xl");
    assert.equal(m2.vision, false);
    assert.equal(m2.isTextGeneration, false);
});

test("ProviderModelFetcher: DeepSeek 官方端点与列表解析", async () => {
    let capturedUrl = "";
    let capturedAuth = "";

    const fakeFetch: typeof fetch = async (input, init) => {
        capturedUrl = String(input);
        capturedAuth = (init?.headers as Record<string, string>)?.["Authorization"] ?? "";
        return new Response(
            JSON.stringify({
                data: [
                    { id: "deepseek-chat" },
                    { id: "deepseek-reasoner" },
                ],
            }),
            { status: 200 },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "deepseek",
        model: "deepseek-chat",
        apiKey: CANARY_API_KEY,
    };

    const models = await fetcher.fetchModels(config, { fetch: fakeFetch });

    assert.equal(capturedUrl, "https://api.deepseek.com/models");
    assert.equal(capturedAuth, `Bearer ${CANARY_API_KEY}`);
    assert.deepEqual(
        models.map((m) => m.id),
        ["deepseek-chat", "deepseek-reasoner"],
    );
});

test("ProviderModelFetcher: openai-compatible 端点、可选认证与 data/models 数组兼容", async () => {
    let capturedUrl = "";
    let capturedAuth: string | undefined = undefined;

    const fakeFetch: typeof fetch = async (input, init) => {
        capturedUrl = String(input);
        capturedAuth = (init?.headers as Record<string, string>)?.["Authorization"];
        return new Response(
            JSON.stringify({
                models: [
                    { id: "custom-qwen-72b" },
                    { id: "custom-deepseek-v3" },
                ],
            }),
            { status: 200 },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "openai-compatible",
        model: "custom-qwen-72b",
        apiKey: CANARY_API_KEY,
        baseURL: "http://127.0.0.1:8000/v1/",
        contextWindowTokens: 32768,
        maxOutputTokens: 4096,
    };

    const models = await fetcher.fetchModels(config, { fetch: fakeFetch });

    assert.equal(capturedUrl, "http://127.0.0.1:8000/v1/models");
    assert.equal(capturedAuth, `Bearer ${CANARY_API_KEY}`);
    assert.deepEqual(
        models.map((m) => m.id),
        ["custom-qwen-72b", "custom-deepseek-v3"],
    );
});

test("ProviderModelFetcher: openai-compatible 提取 Mistral 模型卡片事实并忽略非法可选字段", async () => {
    const fakeFetch: typeof fetch = async () => new Response(
        JSON.stringify({
            data: [
                {
                    id: "chat-model",
                    name: "Chat Model",
                    max_context_length: 1_048_576,
                    capabilities: {
                        completion_chat: true,
                        function_calling: true,
                        reasoning: true,
                        vision: true,
                    },
                },
                {
                    id: "ocr-model",
                    max_context_length: 32_768,
                    capabilities: {
                        completion_chat: false,
                        function_calling: true,
                        reasoning: false,
                        vision: true,
                    },
                },
                {
                    id: "partial-model",
                    name: "  ",
                    max_context_length: -1,
                    capabilities: {
                        completion_chat: "yes",
                        function_calling: null,
                        reasoning: true,
                        vision: false,
                    },
                },
                { id: "id-only" },
            ],
        }),
        { status: 200 },
    );

    const fetcher = new DefaultProviderModelFetcher();
    const models = await fetcher.fetchModels({
        provider: "openai-compatible",
        apiKey: CANARY_API_KEY,
        baseURL: "https://api.mistral.ai/v1",
    }, { fetch: fakeFetch });

    const chat = models.find(model => model.id === "chat-model");
    assert.equal(chat?.displayName, "Chat Model");
    assert.equal(chat?.contextWindowTokens, 1_048_576);
    assert.equal(chat?.isTextGeneration, true);
    assert.equal(chat?.supportsTools, true);
    assert.equal(chat?.reasoning, true);
    assert.equal(chat?.vision, true);

    const ocr = models.find(model => model.id === "ocr-model");
    assert.equal(ocr?.isTextGeneration, false);
    assert.equal(ocr?.supportsTools, true);
    assert.equal(ocr?.reasoning, false);
    assert.equal(ocr?.vision, true);

    const partial = models.find(model => model.id === "partial-model");
    assert.equal(partial?.displayName, undefined);
    assert.equal(partial?.contextWindowTokens, undefined);
    assert.equal(partial?.isTextGeneration, undefined);
    assert.equal(partial?.supportsTools, undefined);
    assert.equal(partial?.reasoning, true);
    assert.equal(partial?.vision, false);

    assert.deepEqual(models.find(model => model.id === "id-only"), { id: "id-only" });
});

test("ProviderModelFetcher: openai-compatible 缺少有效 id 时返回 protocol", async () => {
    const fakeFetch: typeof fetch = async () => new Response(
        JSON.stringify({ data: [{ name: "missing-id" }] }),
        { status: 200 },
    );
    const fetcher = new DefaultProviderModelFetcher();
    await assert.rejects(
        fetcher.fetchModels({ provider: "openai-compatible", apiKey: CANARY_API_KEY, baseURL: "https://api.mistral.ai/v1" }, { fetch: fakeFetch }),
        (error: unknown) => error instanceof ModelCatalogError && error.kind === "protocol",
    );
});

test("ProviderModelFetcher: HTTP 状态码映射到约定的脱敏错误分类且不泄露凭据或响应正文", async () => {
    const statusCases = [
        { status: 401, expectedKind: "authentication" },
        { status: 403, expectedKind: "permission" },
        { status: 404, expectedKind: "unsupported" },
        { status: 405, expectedKind: "unsupported" },
        { status: 501, expectedKind: "unsupported" },
        { status: 500, expectedKind: "unavailable" },
        { status: 502, expectedKind: "unavailable" },
        { status: 503, expectedKind: "unavailable" },
        { status: 400, expectedKind: "protocol" },
        { status: 429, expectedKind: "protocol" },
    ] as const;

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "openai",
        model: "gpt-4o",
        apiKey: CANARY_API_KEY,
    };

    for (const { status, expectedKind } of statusCases) {
        const fakeFetch: typeof fetch = async () => {
            return new Response("RAW SENSITIVE BODY TEXT: { error: 'secret-detail' }", {
                status,
                headers: { "Content-Type": "text/plain" },
            });
        };

        await assert.rejects(
            async () => {
                await fetcher.fetchModels(config, { fetch: fakeFetch });
            },
            (err: unknown) => {
                assert(err instanceof ModelCatalogError);
                assert.equal(err.kind, expectedKind);
                assert.equal(err.status, status);
                // 确保错误信息中不含敏感凭据及原始敏感响应体
                assert.doesNotMatch(err.message, new RegExp(CANARY_API_KEY));
                assert.doesNotMatch(err.message, /RAW SENSITIVE BODY/);
                return true;
            },
        );
    }
});

test("ProviderModelFetcher: 网络故障映射为 unavailable 且不泄露凭据", async () => {
    const fakeFetch: typeof fetch = async () => {
        throw new TypeError("fetch failed: ECONNREFUSED 127.0.0.1:80");
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "google",
        model: "gemini-2.5-flash",
        apiKey: CANARY_API_KEY,
    };

    await assert.rejects(
        async () => {
            await fetcher.fetchModels(config, { fetch: fakeFetch });
        },
        (err: unknown) => {
            assert(err instanceof ModelCatalogError);
            assert.equal(err.kind, "unavailable");
            assert.doesNotMatch(err.message, new RegExp(CANARY_API_KEY));
            return true;
        },
    );
});

test("ProviderModelFetcher: 超时控制共享并映射为 timeout", async () => {
    const fakeFetch: typeof fetch = async (_input, init) => {
        return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
                const err = new Error("aborted");
                err.name = "AbortError";
                reject(err);
            });
        });
    };

    // 使用较短超时 20ms 测试超时机制
    const fetcher = new DefaultProviderModelFetcher(20);
    const config: LLMConfig = {
        provider: "anthropic",
        model: "claude-sonnet-4-5",
        apiKey: CANARY_API_KEY,
    };

    await assert.rejects(
        async () => {
            await fetcher.fetchModels(config, { fetch: fakeFetch });
        },
        (err: unknown) => {
            assert(err instanceof ModelCatalogError);
            assert.equal(err.kind, "timeout");
            assert.match(err.message, /timed out after 20ms/);
            assert.doesNotMatch(err.message, new RegExp(CANARY_API_KEY));
            return true;
        },
    );
});

test("ProviderModelFetcher: 外部 AbortSignal 取消映射为 cancelled", async () => {
    const fakeFetch: typeof fetch = async (_input, init) => {
        return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
                const err = new Error("aborted");
                err.name = "AbortError";
                reject(err);
            });
        });
    };

    const fetcher = new DefaultProviderModelFetcher(10000);
    const config: LLMConfig = {
        provider: "deepseek",
        model: "deepseek-chat",
        apiKey: CANARY_API_KEY,
    };

    const controller = new AbortController();
    setTimeout(() => controller.abort(), 10);

    await assert.rejects(
        async () => {
            await fetcher.fetchModels(config, { fetch: fakeFetch, signal: controller.signal });
        },
        (err: unknown) => {
            assert(err instanceof ModelCatalogError);
            assert.equal(err.kind, "cancelled");
            assert.doesNotMatch(err.message, new RegExp(CANARY_API_KEY));
            return true;
        },
    );
});

test("ProviderModelFetcher: 非法 JSON 与畸形响应结构映射为 protocol 错误", async () => {
    const badCases = [
        "not valid json text",
        JSON.stringify({ notData: 123 }),
        JSON.stringify({ data: "not an array" }),
        JSON.stringify({ data: [{ noId: true }] }),
        JSON.stringify({ data: [{ id: "" }] }),
    ];

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "openai",
        model: "gpt-4o",
        apiKey: CANARY_API_KEY,
    };

    for (const badContent of badCases) {
        const fakeFetch: typeof fetch = async () => {
            return new Response(badContent, { status: 200, headers: { "Content-Type": "application/json" } });
        };

        await assert.rejects(
            async () => {
                await fetcher.fetchModels(config, { fetch: fakeFetch });
            },
            (err: unknown) => {
                assert(err instanceof ModelCatalogError);
                assert.equal(err.kind, "protocol");
                return true;
            },
        );
    }
});

test("ProviderModelFetcher: createLlmModelCatalog() 默认集成 DefaultProviderModelFetcher 并执行在线拉取", async () => {
    let called = false;
    const fakeFetch: typeof fetch = async () => {
        called = true;
        return new Response(
            JSON.stringify({
                data: [{ id: "gpt-4o" }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const catalog = createLlmModelCatalog({
        sources: [{
            provider: "openai",
            protocol: "chat-completions",
            staticModels: [],
            discover: (config, options) => fetcher.fetchModels(config, options),
        }],
        isProtocolImplemented: () => true,
    });
    const config: LLMConfig = {
        provider: "openai",
        model: "gpt-4o",
        apiKey: CANARY_API_KEY,
    };

    const result = await catalog.list(config, { fetch: fakeFetch });
    assert.equal(called, true);
    assert.equal(result.length, 1);
    assert.equal(result[0]?.id, "gpt-4o");
    assert.equal(result[0]?.availabilitySource, "live");
});

test("ProviderModelFetcher: opencode-go 官方目录解析模型容量与能力", async () => {
    let capturedUrl = "";
    let capturedAuth = "";
    const fakeFetch: typeof fetch = async (input, init) => {
        capturedUrl = String(input);
        capturedAuth = (init?.headers as Record<string, string>)?.["Authorization"] ?? "";
        return new Response(
            JSON.stringify({ data: [{
                id: "kimi-k3",
                name: "Kimi K3",
                type: "chat",
                modalities: { input: ["text", "image/jpeg"], output: ["text"] },
                capabilities: {
                    reasoning: { supported: true },
                    tools: { supported: true },
                    structured_output: true,
                },
                limit: { context: 1_048_576, output: 131_072 },
                api: { "chat-completions": { capabilities: { tools: { choice: ["auto"] } } } },
            }] }),
            { status: 200, headers: { "Content-Type": "application/json" } },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const config: LLMConfig = {
        provider: "opencode-go",
        model: "kimi-k3",
        apiKey: CANARY_API_KEY,
    };

    const models = await fetcher.fetchModels(config, { fetch: fakeFetch });

    assert.equal(capturedUrl, "https://opencode.ai/inference/go/v1/models");
    assert.equal(capturedAuth, `Bearer ${CANARY_API_KEY}`);
    assert.deepEqual(models, [{
        id: "kimi-k3",
        displayName: "Kimi K3",
        protocol: "chat-completions",
        contextWindowTokens: 1_048_576,
        maxOutputTokens: 131_072,
        reasoning: true,
        vision: true,
        supportsTools: true,
        supportsRequiredToolChoice: false,
        isTextGeneration: true,
        supportsStrictOutput: true,
    }]);
});

test("ProviderModelFetcher: opencode-go 畸形响应映射为脱敏 protocol 错误", async () => {
    const fakeFetch: typeof fetch = async () => new Response(JSON.stringify({ unexpected: true }), { status: 200 });
    const fetcher = new DefaultProviderModelFetcher();
    await assert.rejects(
        fetcher.fetchModels(
            { provider: "opencode-go", model: "kimi-k3", apiKey: CANARY_API_KEY },
            { fetch: fakeFetch },
        ),
        (error: unknown) => error instanceof ModelCatalogError
            && error.kind === "protocol"
            && !String(error.message).includes(CANARY_API_KEY),
    );
});

test("ProviderModelFetcher: opencode-go 正确处理缺省字段、纯文本模态与非法容量值", async () => {
    const fakeFetch: typeof fetch = async () => new Response(
        JSON.stringify({
            data: [
                {
                    id: "  embed-1  ",
                    name: "   ",
                    type: "embedding",
                    limit: { context: 0, output: 1.5 },
                },
                {
                    id: "text-only",
                    type: "chat",
                    modalities: { input: ["text", 123], output: ["text"] },
                    limit: { context: -10, output: 4096 },
                    api: { "chat-completions": { capabilities: { tools: { choice: ["auto", "required"] } } } },
                },
            ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
    );

    const fetcher = new DefaultProviderModelFetcher();
    const models = await fetcher.fetchModels(
        { provider: "opencode-go", model: "text-only", apiKey: CANARY_API_KEY },
        { fetch: fakeFetch },
    );

    assert.deepEqual(models, [
        {
            id: "embed-1",
            isTextGeneration: false,
        },
        {
            id: "text-only",
            protocol: "chat-completions",
            maxOutputTokens: 4096,
            vision: false,
            supportsRequiredToolChoice: true,
            isTextGeneration: true,
        },
    ]);
});

test("ProviderModelFetcher: opencode-go 畸形模型条目映射为脱敏 protocol 错误", async () => {
    const fetcher = new DefaultProviderModelFetcher();
    for (const badItem of [null, {}, { id: "   " }]) {
        const fakeFetch: typeof fetch = async () => new Response(JSON.stringify({ data: [badItem] }), { status: 200 });
        await assert.rejects(
            fetcher.fetchModels(
                { provider: "opencode-go", model: "kimi-k3", apiKey: CANARY_API_KEY },
                { fetch: fakeFetch },
            ),
            (error: unknown) => error instanceof ModelCatalogError
                && error.kind === "protocol"
                && !String(error.message).includes(CANARY_API_KEY),
        );
    }
});

test("ProviderModelFetcher: OpenRouter 正确处理缺省字段、非法容量与单段/空 modality", async () => {
    const fakeFetch: typeof fetch = async () => new Response(
        JSON.stringify({
            data: [
                {
                    id: "  vision-only  ",
                    name: "   ",
                    context_length: 0,
                    top_provider: { max_completion_tokens: 1.5 },
                    architecture: { modality: "image" },
                },
                {
                    id: "text-only",
                    context_length: -10,
                    top_provider: null,
                    architecture: { modality: "text" },
                },
                {
                    id: "empty-modality",
                    architecture: { modality: "" },
                },
                {
                    id: "non-string-modality",
                    architecture: { modality: 42 },
                },
                {
                    id: "no-arch",
                    architecture: null,
                },
            ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
    );

    const fetcher = new DefaultProviderModelFetcher();
    const models = await fetcher.fetchModels(
        { provider: "openrouter", model: "vision-only", apiKey: CANARY_API_KEY },
        { fetch: fakeFetch },
    );

    assert.deepEqual(models, [
        { id: "vision-only", vision: true },
        { id: "text-only", vision: false },
        { id: "empty-modality" },
        { id: "non-string-modality" },
        { id: "no-arch" },
    ]);
});

test("ProviderModelFetcher: OpenRouter 畸形响应与畸形条目映射为脱敏 protocol 错误", async () => {
    const fetcher = new DefaultProviderModelFetcher();
    const badPayloads = [
        null,
        { unexpected: true },
        { data: [null] },
        { data: [{}] },
        { data: [{ id: "   " }] },
    ];
    for (const payload of badPayloads) {
        const fakeFetch: typeof fetch = async () => new Response(JSON.stringify(payload), { status: 200 });
        await assert.rejects(
            fetcher.fetchModels(
                { provider: "openrouter", model: "a/b", apiKey: CANARY_API_KEY },
                { fetch: fakeFetch },
            ),
            (error: unknown) => error instanceof ModelCatalogError
                && error.kind === "protocol"
                && !String(error.message).includes(CANARY_API_KEY),
        );
    }
});

test("ProviderModelFetcher: fetchModels 处理预取消信号、透传 ModelCatalogError 与未知 provider", async () => {
    const fetcher = new DefaultProviderModelFetcher();

    const preAborted = new AbortController();
    preAborted.abort();
    let fetchCalled = false;
    await assert.rejects(
        fetcher.fetchModels(
            { provider: "openai", model: "gpt-4o", apiKey: CANARY_API_KEY },
            {
                signal: preAborted.signal,
                fetch: async () => {
                    fetchCalled = true;
                    return new Response("{}");
                },
            },
        ),
        (error: unknown) => error instanceof ModelCatalogError && error.kind === "cancelled",
    );
    assert.equal(fetchCalled, false);

    const passthroughError = new ModelCatalogError("permission", "Custom permission failure.", 403);
    await assert.rejects(
        fetcher.fetchModels(
            { provider: "openai", model: "gpt-4o", apiKey: CANARY_API_KEY },
            {
                fetch: async () => {
                    throw passthroughError;
                },
            },
        ),
        (error: unknown) => error === passthroughError,
    );

    await assert.rejects(
        fetcher.fetchModels(
            { provider: "unknown-provider", apiKey: CANARY_API_KEY } as unknown as LLMConfig,
            { fetch: async () => new Response("{}") },
        ),
        (error: unknown) => error instanceof ModelCatalogError && error.kind === "unsupported",
    );
});

test("ProviderModelFetcher: Google 自定义 baseURL、无前缀名称、缺省字段与畸形载荷处理", async () => {
    let capturedUrl = "";
    const fakeFetch: typeof fetch = async (input) => {
        capturedUrl = String(input);
        return new Response(
            JSON.stringify({
                models: [
                    {
                        name: "  embedding-001  ",
                        displayName: "   ",
                        inputTokenLimit: 0,
                        outputTokenLimit: -5,
                        supportedGenerationMethods: ["embedContent", 123],
                    },
                    {
                        name: "models/bare-model",
                    },
                ],
                nextPageToken: "",
            }),
            { status: 200 },
        );
    };

    const fetcher = new DefaultProviderModelFetcher();
    const models = await fetcher.fetchModels(
        {
            provider: "google",
            model: "embedding-001",
            apiKey: CANARY_API_KEY,
            baseURL: "https://custom.google.proxy/v1beta/",
        },
        { fetch: fakeFetch },
    );

    assert.equal(capturedUrl, "https://custom.google.proxy/v1beta/models");
    assert.deepEqual(models, [
        {
            id: "embedding-001",
            supportedGenerationMethods: ["embedContent"],
            isTextGeneration: false,
        },
        {
            id: "bare-model",
        },
    ]);

    const badPayloads = [
        null,
        { unexpected: true },
        { models: [null] },
        { models: [{ name: "   " }] },
        { models: [{ name: "models/ok" }], nextPageToken: 123 },
    ];
    for (const payload of badPayloads) {
        await assert.rejects(
            fetcher.fetchModels(
                { provider: "google", model: "gemini-2.5-flash", apiKey: CANARY_API_KEY },
                { fetch: async () => new Response(JSON.stringify(payload), { status: 200 }) },
            ),
            (error: unknown) => error instanceof ModelCatalogError && error.kind === "protocol",
        );
    }
});

test("ProviderModelFetcher: Anthropic 提取容量字段并拒绝畸形载荷与无效游标", async () => {
    const fakeFetch: typeof fetch = async () => new Response(
        JSON.stringify({
            data: [
                {
                    id: "  claude-opus-4  ",
                    display_name: "  Claude Opus 4  ",
                    max_input_tokens: 200_000,
                    max_tokens: 32_000,
                },
                {
                    id: "claude-minimal",
                    display_name: "   ",
                    max_input_tokens: -1,
                    max_tokens: 1.5,
                },
            ],
            has_more: false,
        }),
        { status: 200 },
    );

    const fetcher = new DefaultProviderModelFetcher();
    const models = await fetcher.fetchModels(
        { provider: "anthropic", model: "claude-opus-4", apiKey: CANARY_API_KEY },
        { fetch: fakeFetch },
    );
    assert.deepEqual(models, [
        {
            id: "claude-opus-4",
            displayName: "Claude Opus 4",
            contextWindowTokens: 200_000,
            maxOutputTokens: 32_000,
        },
        {
            id: "claude-minimal",
        },
    ]);

    const badPayloads = [
        null,
        { unexpected: true },
        { data: [null] },
        { data: [{ id: "   " }] },
        { data: [{ id: "claude-1" }], has_more: true, last_id: "   " },
    ];
    for (const payload of badPayloads) {
        await assert.rejects(
            fetcher.fetchModels(
                { provider: "anthropic", model: "claude-opus-4", apiKey: CANARY_API_KEY },
                { fetch: async () => new Response(JSON.stringify(payload), { status: 200 }) },
            ),
            (error: unknown) => error instanceof ModelCatalogError && error.kind === "protocol",
        );
    }
});

test("ProviderModelFetcher: openai-compatible 支持字符串列表条目与空 apiKey 并拒绝空白字符串", async () => {
    let capturedHeaders: Record<string, string> = {};
    const fetcher = new DefaultProviderModelFetcher();
    const models = await fetcher.fetchModels(
        {
            provider: "openai-compatible",
            apiKey: "   ",
            baseURL: "http://127.0.0.1:8000/v1",
        },
        {
            fetch: async (_input, init) => {
                capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
                return new Response(JSON.stringify({ models: ["  llama-3  ", "qwen-2.5"] }), { status: 200 });
            },
        },
    );

    assert.equal(capturedHeaders["Authorization"], undefined);
    assert.deepEqual(models, [{ id: "llama-3" }, { id: "qwen-2.5" }]);

    await assert.rejects(
        fetcher.fetchModels(
            {
                provider: "openai-compatible",
                apiKey: "",
                baseURL: "http://127.0.0.1:8000/v1",
            },
            { fetch: async () => new Response(JSON.stringify({ data: ["   "] }), { status: 200 }) },
        ),
        (error: unknown) => error instanceof ModelCatalogError && error.kind === "protocol",
    );
});
