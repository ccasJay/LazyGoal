import {isRecord} from "../../../../packages/web-contracts/src/index";
import type {OpenCodeGoModelCatalog} from "../../../../packages/web-contracts/src/wire";

const modelsURL = "https://opencode.ai/inference/go/v1/models";
const maxCatalogBytes = 2 * 1024 * 1024;

export class OpenCodeGoCatalogError extends Error {
    constructor(readonly code: "opencode_go_key_rejected" | "opencode_go_catalog_unavailable" | "opencode_go_model_unavailable") {
        super(code);
    }
}

function text(value: unknown, maxLength: number): value is string {
    return typeof value === "string" && value.length > 0 && value.length <= maxLength && value.trim() === value;
}

/**
 * 只向 Go 官方目录发送当前连接的凭据；不跟随目录中的模型端点，不发起推理。
 * 只有明确具备文本输入、输出和工具能力的模型才能进入角色选择。
 */
export async function openCodeGoModels(secret: string): Promise<OpenCodeGoModelCatalog["models"]> {
    try {
        const response = await fetch(modelsURL, {
            headers: {authorization: "Bearer " + secret, accept: "application/json"},
            signal: AbortSignal.timeout(15_000),
            redirect: "error",
        });
        if (!response.ok || !response.body) {
            await response.body?.cancel();
            throw new OpenCodeGoCatalogError(response.status === 401 || response.status === 403
                ? "opencode_go_key_rejected" : "opencode_go_catalog_unavailable");
        }
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let length = 0;
        try {
            for (;;) {
                const part = await reader.read();
                if (part.done) break;
                length += part.value.byteLength;
                if (length > maxCatalogBytes) throw new Error("Model catalog too large");
                chunks.push(part.value);
            }
        } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
        }
        const catalog: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!isRecord(catalog) || catalog.object !== "list" || !Array.isArray(catalog.data))
            throw new Error("Invalid Go model catalog");

        const models = new Map<string, string>();
        for (const item of catalog.data) {
            if (!isRecord(item) || item.type !== "chat" || !text(item.id, 256) || !text(item.name, 256) ||
                !isRecord(item.capabilities) || !isRecord(item.capabilities.tools) || item.capabilities.tools.supported !== true ||
                !isRecord(item.modalities) || !Array.isArray(item.modalities.input) || !item.modalities.input.includes("text") ||
                !Array.isArray(item.modalities.output) || !item.modalities.output.includes("text")) continue;
            if (models.has(item.id) && models.get(item.id) !== item.name) throw new Error("Conflicting Go model identifier");
            models.set(item.id, item.name);
        }
        if (!models.size) throw new Error("No Go text tool models");
        return Array.from(models, ([id, name]) => ({id, name}));
    } catch (error) {
        if (error instanceof OpenCodeGoCatalogError) throw error;
        // 供应商响应可能包含敏感信息，只返回固定诊断。
        throw new OpenCodeGoCatalogError("opencode_go_catalog_unavailable");
    }
}
