import type {
    BrowserSettings,
    BrowserSettingsConnection,
    BrowserSettingsDiagnostic,
    BrowserSettingsEdit,
    BrowserSettingsError,
    BrowserSettingsModel,
    BrowserSettingsWriteInput,
    BrowserSettingsWriteResult,
    BrowserProviderModel,
    BrowserJsonValue,
} from "../../../packages/web-contracts/src/index";

/**
 * 设置页中一条模型的文本草稿。
 *
 * @remarks
 * 容量字段保存用户输入原文，提交时才解析为数字，因此非法输入不会在输入过程中被丢弃。
 * `source` 来自已加载或自动发现的模型，用于在整对象写入时保留展示名与能力标记。手动新增的空白行没有来源。
 *
 * @example
 * ```ts
 * const draft: SettingsModelDraft = { id: "gpt-4o", contextWindow: "128000", maxOutputTokens: "" };
 * ```
 */
export interface SettingsModelDraft {
    /** 已加载或自动发现的模型事实。 */
    readonly source?: BrowserSettingsModel;
    /** 模型标识原文。 */
    readonly id: string;
    /** 上下文窗口 Token 数的输入原文。 */
    readonly contextWindow: string;
    /** 单次补全最大输出 Token 的输入原文；空串表示不声明该字段。 */
    readonly maxOutputTokens: string;
}

/**
 * 设置页中一个连接的草稿。
 *
 * @remarks
 * `family` 与 `name` 共同定位 `providers.<family>.<name>`，编辑既有连接时两者只读。
 * `apiKey` 留空表示保留磁盘上的原凭据，因此草稿从不承载明文凭据。
 *
 * @example
 * ```ts
 * const draft = createConnectionDraft(connection);
 * ```
 */
export interface SettingsConnectionDraft {
    /** 适配器家族。 */
    readonly family: string;
    /** 连接实例名。 */
    readonly name: string;
    /** 端点覆盖原文；空串表示不声明覆盖。 */
    readonly baseURL: string;
    /** 新凭据原文；空串表示保留原凭据。 */
    readonly apiKey: string;
    /** 磁盘上是否已保存凭据，只用于说明留空语义。 */
    readonly hasApiKey: boolean;
    /** 该连接声明的模型草稿。 */
    readonly models: readonly SettingsModelDraft[];
}

/**
 * 一次提交的字段路径编辑计划。
 *
 * @remarks
 * `invalid` 表示草稿尚未形成合法输入，调用方应禁用提交并展示 `message`；
 * `edits` 可能为空数组，表示草稿与已加载内容一致。
 */
export type SettingsEditPlan =
    | { readonly kind: "edits"; readonly edits: readonly BrowserSettingsEdit[] }
    | { readonly kind: "invalid"; readonly message: string };

/**
 * 设置读写端口。
 *
 * @remarks
 * 读取始终返回最新脱敏投影；写入按字段路径提交并携带调用方持有的版本令牌。
 * 组件使用 `browserApi` 的实现，测试可替换为内存实现。
 *
 * @example
 * ```ts
 * const client: SettingsClient = { read: () => browserApi.getSettings(), write: input => browserApi.writeSettings(input) };
 * ```
 */
export interface SettingsClient {
    /** 读取最新的设置投影。 */
    read(signal?: AbortSignal): Promise<BrowserSettings>;
    /** 提交字段路径编辑；失败以稳定错误码返回，不抛出。 */
    write(input: BrowserSettingsWriteInput): Promise<BrowserSettingsWriteResult>;
}

/**
 * 一次保存的结果。
 *
 * @remarks
 * `saved` 与 `conflict` 都携带重新读取后的设置，调用方据此替换已加载视图；
 * `saved_read_failed` 表示写入已提交，应重新加载读取视图。
 * `conflict` 表示文件被外部修改，草稿应由调用方保留并允许再次提交。
 */
export type SettingsSaveOutcome =
    | { readonly kind: "saved"; readonly settings: BrowserSettings }
    | { readonly kind: "saved_read_failed" }
    | { readonly kind: "conflict"; readonly settings: BrowserSettings }
    | {
        readonly kind: "rejected";
        readonly error: BrowserSettingsError;
        readonly diagnostics: readonly BrowserSettingsDiagnostic[];
    };

/** 从已加载模型创建一条可编辑草稿；不传参数时创建空白行。 */
export function createModelDraft(model?: BrowserSettingsModel): SettingsModelDraft {
    return {
        ...(model === undefined ? {} : { source: model }),
        id: model?.id ?? "",
        contextWindow: model === undefined ? "" : String(model.contextWindowTokens),
        maxOutputTokens: model?.maxOutputTokens === undefined ? "" : String(model.maxOutputTokens),
    };
}

/**
 * 判断在线模型是否可用于 LazyGoal 的文本执行。
 *
 * @remarks
 * 只有 Provider 明确声明不支持文本生成或工具调用时才排除；未知能力保持可添加，
 * 由运行期目录在完整事实可用时再做可选性判定。
 *
 * @example
 * ```ts
 * const usable = models.filter(isDiscoverableProviderModel);
 * ```
 */
export function isDiscoverableProviderModel(model: BrowserProviderModel): boolean {
    return model.isTextGeneration !== false && model.supportsTools !== false;
}

/**
 * 从在线模型事实创建可编辑草稿。
 *
 * @remarks
 * 容量缺失时保持空串，由设置校验要求用户补齐；不得补 0 或猜测默认值。
 *
 * @example
 * ```ts
 * const draft = createDiscoveredModelDraft({ id: "m", name: "Model" });
 * ```
 */
export function createDiscoveredModelDraft(model: BrowserProviderModel): SettingsModelDraft {
    return {
        id: model.id,
        contextWindow: model.contextWindowTokens === undefined ? "" : String(model.contextWindowTokens),
        maxOutputTokens: model.maxOutputTokens === undefined ? "" : String(model.maxOutputTokens),
    };
}

/** 从已加载连接创建草稿；不传参数时创建空白连接。 */
export function createConnectionDraft(connection?: BrowserSettingsConnection): SettingsConnectionDraft {
    return {
        family: connection?.family ?? "",
        name: connection?.name ?? "",
        baseURL: connection?.baseURL ?? "",
        apiKey: "",
        hasApiKey: connection?.hasApiKey ?? false,
        models: connection === undefined ? [] : connection.models.map(model => createModelDraft(model)),
    };
}

/**
 * 把连接草稿转换为字段路径编辑。
 *
 * @remarks
 * 编辑既有连接时只写入发生变化的字段：容量与输出上限定位到具体数组元素，
 * 元素增删与整行替换写入完整模型对象，删除以省略 `value` 表达。
 * 传入 `undefined` 的 `original` 时按新连接整体写入，此时凭据必填。
 *
 * @param original - 该连接当前的已加载事实；新连接为 `undefined`。
 * @param draft - 用户正在编辑的草稿。
 * @returns 可直接提交的编辑计划；草稿未形成合法输入时返回 `invalid`。
 *
 * @example
 * ```ts
 * const plan = buildConnectionEdit(connection, draft);
 * if (plan.kind === "edits") await browserApi.writeSettings({ expected, edits: plan.edits });
 * ```
 */
export function buildConnectionEdit(
    original: BrowserSettingsConnection | undefined,
    draft: SettingsConnectionDraft,
): SettingsEditPlan {
    const family = draft.family.trim();
    const name = draft.name.trim();
    if (family.length === 0) return { kind: "invalid", message: "A provider family is required." };
    if (name.length === 0) return { kind: "invalid", message: "A connection name is required." };
    const apiKey = draft.apiKey.trim();
    if (original === undefined && apiKey.length === 0) {
        return { kind: "invalid", message: "An API key is required for a new connection." };
    }
    const models = readModelDrafts(draft.models);
    if (models.kind === "invalid") return models;
    const baseURL = draft.baseURL.trim();
    const connectionPath = ["providers", family, name];

    if (original === undefined) {
        return {
            kind: "edits",
            edits: [{
                path: connectionPath,
                value: {
                    apiKey,
                    ...(baseURL.length === 0 ? {} : { baseUrl: baseURL }),
                    models: models.models.map((model, index) => connectionModelValue(model, draft.models[index]?.source)),
                },
            }],
        };
    }

    const edits: BrowserSettingsEdit[] = [];
    if (baseURL.length === 0) {
        if (original.baseURL !== undefined) edits.push({ path: [...connectionPath, "baseUrl"] });
    } else if (baseURL !== original.baseURL) {
        edits.push({ path: [...connectionPath, "baseUrl"], value: baseURL });
    }
    if (apiKey.length > 0) edits.push({ path: [...connectionPath, "apiKey"], value: apiKey });

    models.models.forEach((model, index) => {
        const current = original.models[index];
        if (current !== undefined && current.id === model.id) {
            if (model.contextWindowTokens !== current.contextWindowTokens) {
                edits.push({ path: [...connectionPath, "models", index, "contextWindow"], value: model.contextWindowTokens });
            }
            if (model.maxOutputTokens !== current.maxOutputTokens) {
                edits.push(model.maxOutputTokens === undefined
                    ? { path: [...connectionPath, "models", index, "maxOutputTokens"] }
                    : { path: [...connectionPath, "models", index, "maxOutputTokens"], value: model.maxOutputTokens });
            }
            return;
        }
        edits.push({
            path: [...connectionPath, "models", index],
            value: connectionModelValue(model, draft.models[index]?.source),
        });
    });
    for (let index = original.models.length - 1; index >= models.models.length; index -= 1) {
        edits.push({ path: [...connectionPath, "models", index] });
    }
    return { kind: "edits", edits };
}

/** 删除一个连接的字段路径编辑。 */
export function buildConnectionDeleteEdit(connection: BrowserSettingsConnection): BrowserSettingsEdit {
    return { path: ["providers", connection.family, connection.name] };
}

/**
 * 提交编辑并在成功后重新读取设置。
 *
 * @remarks
 * 冲突时仍重新读取，使调用方能在保留草稿的同时持有最新版本令牌；
 * 拒绝时不重新读取，磁盘内容未被本次提交改变。
 *
 * @param client - 设置读写端口。
 * @param current - 当前已加载设置，其版本令牌作为预期版本提交。
 * @param edits - 字段路径编辑。
 * @param onCommit - 写入确认后立即通知调用方，此时尚未重新读取。
 * @returns 保存结果；写入传输失败向上抛出。
 *
 * @example
 * ```ts
 * const outcome = await saveSettingsEdits(client, settings, edits);
 * if (outcome.kind === "conflict") showConflictNotice();
 * ```
 */
export async function saveSettingsEdits(
    client: SettingsClient,
    current: BrowserSettings,
    edits: readonly BrowserSettingsEdit[],
    onCommit?: () => void,
): Promise<SettingsSaveOutcome> {
    const result = await client.write({ expected: current.version, edits });
    if (result.ok) {
        onCommit?.();
        try {
            return { kind: "saved", settings: await client.read() };
        } catch {
            return { kind: "saved_read_failed" };
        }
    }
    if (result.error === "settings_conflict") return { kind: "conflict", settings: await client.read() };
    return { kind: "rejected", error: result.error, diagnostics: result.diagnostics ?? [] };
}

/** 稳定失败码对应的界面说明。 */
export function settingsErrorText(code: string): string {
    if (code === "settings_conflict") {
        return "The settings file changed outside this page. Reload the settings and try again.";
    }
    if (code === "settings_invalid") {
        return "settings.json rejected this change. Fix the reported fields and try again.";
    }
    if (code === "settings_path_not_writable") {
        return "This part of settings.json cannot be written from this page. Edit the file directly.";
    }
    return "Settings are unavailable. Check that the server can read settings.json.";
}

type ModelListResult =
    | { readonly kind: "models"; readonly models: readonly BrowserSettingsModel[] }
    | { readonly kind: "invalid"; readonly message: string };

/** 解析模型草稿；任何一行不合法都不产生编辑。 */
function readModelDrafts(drafts: readonly SettingsModelDraft[]): ModelListResult {
    const models: BrowserSettingsModel[] = [];
    for (const [index, draft] of drafts.entries()) {
        const id = draft.id.trim();
        if (id.length === 0) return { kind: "invalid", message: `Model ${index + 1} needs a model ID.` };
        const contextWindowTokens = parseCapacity(draft.contextWindow);
        if (contextWindowTokens === undefined) {
            return { kind: "invalid", message: `Context window for "${id}" must be a positive whole number.` };
        }
        const maxOutputText = draft.maxOutputTokens.trim();
        const maxOutputTokens = maxOutputText.length === 0 ? undefined : parseCapacity(maxOutputText);
        if (maxOutputText.length > 0 && maxOutputTokens === undefined) {
            return { kind: "invalid", message: `Max output for "${id}" must be a positive whole number.` };
        }
        models.push({
            id,
            displayName: draft.source?.displayName ?? id,
            contextWindowTokens,
            ...(maxOutputTokens === undefined ? {} : { maxOutputTokens }),
        });
    }
    return { kind: "models", models };
}

/** 正整数字面量；空串、小数、符号与溢出都返回 `undefined`。 */
function parseCapacity(text: string): number | undefined {
    const trimmed = text.trim();
    if (!/^\d+$/.test(trimmed)) return undefined;
    const value = Number(trimmed);
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/**
 * 写入设置文件时一行模型的完整对象。
 *
 * @remarks
 * 展示名与能力标记取自该行来源，避免数组内移动或删除后串到相邻模型；
 * 与 `id` 相同的展示名不落盘，文件按缺省规则回落到 `id`。
 */
function connectionModelValue(model: BrowserSettingsModel, source: BrowserSettingsModel | undefined): BrowserJsonValue {
    const displayName = source === undefined || source.displayName === source.id ? model.id : source.displayName;
    return {
        id: model.id,
        ...(displayName === model.id ? {} : { displayName }),
        contextWindow: model.contextWindowTokens,
        ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
        ...(source?.reasoning === undefined ? {} : { reasoning: source.reasoning }),
        ...(source?.vision === undefined ? {} : { vision: source.vision }),
        ...(source?.tools === undefined ? {} : { tools: source.tools }),
        ...(source?.supportsRequiredToolChoice === undefined ? {} : { supportsRequiredToolChoice: source.supportsRequiredToolChoice }),
        ...(source?.nativeStructuredOutput === undefined ? {} : { nativeStructuredOutput: source.nativeStructuredOutput }),
    };
}
