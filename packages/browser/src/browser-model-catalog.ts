import type { ModelPreference } from "../../runtime/src/model-preference";
import type {
    BrowserModelCatalog,
    BrowserModelCatalogError,
    BrowserModelCatalogNotice,
    BrowserModelCatalogReadResult,
    BrowserModelOption,
    BrowserModelSource,
    BrowserModelSourceRef,
} from "../../web-contracts/src/index";

export type {
    BrowserModelCatalog,
    BrowserModelCatalogError,
    BrowserModelCatalogNotice,
    BrowserModelCatalogReadResult,
    BrowserModelOption,
    BrowserModelSource,
    BrowserModelSourceRef,
};

/**
 * 将当前 Provider 模型目录裁剪为浏览器白名单。
 *
 * @param provider - 模型描述中的目录来源标识，即模型声明的 `provider`。
 * @param currentModelId - 草稿默认或 Goal 已保存的模型 ID。
 * @param source - 已由本机模型目录完成兼容性判定的模型。
 * @param defaultModelNotice - 草稿偏好需要回退时的可见原因；Goal 目录省略。
 * @param dimension - 当前目录所属连接与可选来源。
 * @returns 仅含当前 Provider 模型与明确列出的非敏感字段。
 */
export function projectBrowserModelCatalog(
    provider: string,
    currentModelId: string,
    source: readonly BrowserModelSource[],
    defaultModelNotice?: BrowserModelCatalog["defaultModelNotice"],
    dimension?: { readonly name?: string | undefined; readonly sources?: readonly BrowserModelSourceRef[] | undefined },
): BrowserModelCatalog {
    return {
        provider,
        ...(dimension?.name === undefined ? {} : { name: dimension.name }),
        ...(dimension?.sources === undefined ? {} : { sources: dimension.sources }),
        currentModelId,
        ...(defaultModelNotice === undefined ? {} : { defaultModelNotice }),
        models: source.filter((model) => model.provider === provider).map((model) => ({
            id: model.id,
            displayName: model.displayName,
            ...(model.contextWindowTokens === undefined ? {} : { contextWindowTokens: model.contextWindowTokens }),
            ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
            ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
            ...(model.reasoningEfforts === undefined ? {} : { reasoningEfforts: model.reasoningEfforts }),
            ...(model.vision === undefined ? {} : { vision: model.vision }),
            availabilitySource: model.availabilitySource,
            metadataSource: model.metadataSource,
            ...(model.agentCapabilitiesConfirmed === true ? { agentCapabilitiesConfirmed: true } : {}),
            selectable: model.selectable,
            ...(model.unavailableReason === undefined ? {} : { unavailableReason: model.unavailableReason }),
        })),
    };
}

/**
 * 从当前目录解析 Web 新 Goal 的默认模型与可见回退原因。
 *
 * @remarks
 * 已保存偏好只作为候选身份；当前连接与模型可选性每次重新验证。
 * 偏好记录的 `(family, name)` 与当前连接不一致（含连接被删除或改写）时给出 `provider_changed`，
 * 同连接但模型不可选时给出 `model_unavailable`。配置默认模型也不可用时 `selected` 缺失，
 * 页面和创建服务须要求明确选择。
 *
 * @param context - 目录来源标识、适配器家族与当前连接实例名（环境变量启动连接省略）。
 * @param configuredModelId - 原配置默认模型 ID。
 * @param preference - 当前工作区已保存的明确选择。
 * @param source - 当前模型目录结果。
 * @returns 页面目录和可用于创建的已验证模型。
 */
export function resolveBrowserDraftModelCatalog(
    context: {
        readonly provider: string;
        readonly family: string;
        readonly name?: string | undefined;
        readonly sources?: readonly BrowserModelSourceRef[] | undefined;
    },
    configuredModelId: string,
    preference: ModelPreference | undefined,
    source: readonly BrowserModelSource[],
): { readonly catalog: BrowserModelCatalog; readonly selected: BrowserModelSource | undefined } {
    const selectable = (modelId: string) => source.find((model) =>
        model.provider === context.provider && model.id === modelId && model.selectable);
    const sameSource = preference !== undefined
        && preference.family === context.family
        && preference.name === context.name;
    const preferred = sameSource ? selectable(preference.modelId) : undefined;
    const notice = preference === undefined ? undefined
        : !sameSource ? "provider_changed" as const
            : preferred === undefined ? "model_unavailable" as const : undefined;
    const selected = preferred ?? selectable(configuredModelId);
    return {
        catalog: projectBrowserModelCatalog(context.provider, selected?.id ?? configuredModelId, source, notice, {
            ...(context.name === undefined ? {} : { name: context.name }),
            ...(context.sources === undefined ? {} : { sources: context.sources }),
        }),
        selected,
    };
}
