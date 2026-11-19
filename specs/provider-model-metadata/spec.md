---
feature: provider-model-metadata
status: proposed
risk: medium
created_at: 2026-11-19
delivered_at: null
supersedes: []
superseded_by: null
---

# Provider 模型元数据核心契约与目录发现 Spec

## 目标与范围

把 Provider 面向的模型元数据与目录来源契约收敛到 `llm-core`，让运行期目录、设置页发现与未来 Provider 共用同一份事实。
不新增包；不在 `llm-core` 复制 `model-catalog` 的合并、排序、可选性或降级；不处理 alias、max output 推导、区域端点传输特判、图片输入、执行协议或已保存 Goal 迁移。

## 结构图

```mermaid
flowchart LR
    PA["Provider A /models"] --> FA["Adapter A discover"]
    PB["Provider B /models"] --> FB["Adapter B discover"]
    FA --> M["llm-core<br/>ModelMetadata / ProviderModel / CatalogSource"]
    FB --> M
    M --> C["model-catalog<br/>merge / sort / select / degrade"]
    M --> W["/api/providers/models"]
    C --> R["runtime model picker"]
    W --> S["settings model browse"]
    S --> D["settings draft"]
    C -.->|"degradable failure"| ST["static CatalogModel fallback"]
    W -.->|"auth / protocol error"| E["inline error"]
```

## 用户故事

- **S1** 作为接入新 Provider 的开发者，我希望只实现 `llm-core` 的模型元数据与目录来源契约，以便运行期目录和设置页自动复用，不用修改目录或 UI 包。
- **S2** 作为使用任意 Provider 连接的用户，我希望模型选择器只提供真正可聊天且具备工具能力的模型，并显示 Provider 返回的真实上下文，以便不选中嵌入、OCR 或音频模型。
- **S3** 作为配置 Provider 连接的用户，我希望浏览在线模型并自动填充上下文，以便不必逐项抄写 Provider 已经返回的参数。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 定义 Provider 模型元数据与目录来源时 | `llm-core` 提供 `ModelMetadata`、`ProviderModel`、`CatalogModel`、`ModelDiscoveryConnection`、`CatalogDiscoverOptions`、`CatalogSource`、`ModelCatalogError`，且只包含契约与错误身份，不含目录算法 | `npx tsc --noEmit` 与 `npm run check:dependencies` |
| R1.2 | S1 | 状态 | `model-catalog` 消费目录来源时 | 只保留合并、排序、可选性与降级行为，使用 `llm-core` 契约，不再定义 Provider 面向的元数据或来源类型 | `npx tsx --test packages/model-catalog/test/model-catalog.test.ts` |
| R1.3 | S1 | 事件 | 新增或迁移 Provider 适配器时 | 只从 `llm-core` 导入契约并把原生元数据映射为 `ProviderModel`；未知事实保持缺省；`llm-adapters` 不再依赖 `model-catalog` | `npm run check:dependencies` 与 `npx tsx --test packages/llm-adapters/test/catalog-fetchers.test.ts` |
| R1.4 | S1 | 事件 | 设置页查询某个连接的在线模型时 | 目录发现入口按已注册 `CatalogSource` 读取并复用现有失败分类；无在线发现时返回静态模型；不复制合并、排序或可选性 | `npx tsx --test packages/model-catalog/test/model-catalog.test.ts` 与 `npx tsx --test apps/goal-board/test/settings-providers.test.tsx` |
| R2.1 | S2 | 事件 | openai-compatible 返回 Mistral 形状卡片时 | 将 `completion_chat`、`function_calling`、`reasoning`、`vision`、`max_context_length`、`name` 映射为 `ProviderModel` 的对应事实 | `npx tsx --test packages/llm-adapters/test/catalog-fetchers.test.ts` |
| R2.2 | S2 | 状态 | `completion_chat` 为 false，或 `completion_chat` 为 true 且 `function_calling` 为 false 时 | 该模型在目录中不可选，原因分别为 `Model does not support text generation.` 与 `Model does not support tool calls.` | `npx tsx --test packages/model-catalog/test/model-catalog.test.ts` |
| R2.3 | S2 | 异常 | 可选元数据缺失或类型非法，或条目缺少有效 id 时 | 缺失或非法的可选字段被省略，其余字段与模型仍保留；缺少有效 id 仍产生 protocol 错误；不得猜测容量或能力 | `npx tsx --test packages/llm-adapters/test/catalog-fetchers.test.ts` |
| R2.4 | S2 | 状态 | 在线上下文与设置声明不同，或在线发现失败时 | 在线上下文优先；在线未给出 `maxOutputTokens` 时保留设置声明值；可降级失败回退静态目录；鉴权、权限、协议错误与取消直接失败 | `npx tsx --test packages/model-catalog/test/model-catalog.test.ts` |
| R3.1 | S3 | 事件 | 设置页请求某个连接的在线模型时 | `/api/providers/models` 成功响应在 `id`、`name` 外返回可选的 `contextWindowTokens`、`maxOutputTokens`、`isTextGeneration`、`supportsTools`；非法响应按现有协议错误处理 | `node scripts/generate-contracts.mjs --check` 与 `npx tsx --test packages/browser/test/browser-provider-actions.test.ts` |
| R3.2 | S3 | 事件 | 用户在连接编辑页打开模型浏览并选择未声明的可用模型时 | 草稿追加一行，预填 id 与 Provider 给出的 `contextWindowTokens`、`maxOutputTokens`；已声明 id 不可重复选择；`isTextGeneration` 或 `supportsTools` 为 false 的模型不出现 | `npx tsx --test apps/goal-board/test/settings-providers.test.tsx` 与 `npm run build:web && npm run test:ui-harness` |
| R3.3 | S3 | 异常 | 浏览请求失败，或新连接缺少所需凭据或端点时 | 就地显示错误或缺失提示，草稿与已保存设置不变；不发出缺少必需凭据的请求 | `npx tsx --test apps/goal-board/test/settings-providers.test.tsx` |
| R3.4 | S3 | 可选 | Provider 未返回上下文或输出容量时 | 仍追加模型行，容量输入保持为空并由用户填写；不得填入 0、猜测值或伪造默认值 | `npx tsx --test apps/goal-board/test/settings-providers.test.tsx` |

组合：真实 Mistral 连接打开设置页浏览并添加 `deepseek-v4-1-flash-1017`，确认预填 `1048576`；运行期选择器不再显示 `mistral-embed-2312`、`mistral-ocr-4` 与 `voxtral-mini-2602`（`npm test`）。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 将 Provider 面向的元数据、目录来源与错误身份收敛到 `llm-core`，不新建包 | 标识、连接配置与模型描述已经在 `llm-core`；两个消费包都已依赖它，避免新包与 `ProviderId`、`ProtocolId`、`LLMConfig` 形成环 | 新建 `model-metadata`：需要迁移标识与配置，或复制模型词表；留在 `model-catalog`：Provider 反向依赖目录编排 |
| `llm-core` 只定义契约与错误身份；合并、排序、可选性、降级与发现读取仍归 `model-catalog` | 避免在核心包复制已有目录行为，保持单一实现 | 把目录算法上移：形成第二份排序与可选性逻辑 |
| `ModelMetadata` 是唯一 Provider 面向词表；`ProviderModel` 与 `CatalogModel` 只增加 id；`LlmModelDescriptor` 保持目录输出，不扩展未消费字段 | 一份能力词表覆盖在线与静态来源，不引入第二套描述符 | 嵌套 capabilities 或扩宽 descriptor：增加迁移面且当前无消费方 |
| Provider 原生解析留在各适配器的 `discover`；`model-catalog` 不出现 Provider 分支，Mistral 字段映射只是其中一例 | 原始 JSON 字段是传输事实，目录只消费统一事实 | 在 `model-catalog` 做主机或形状特判：新增 Provider 仍要改目录 |
| 设置页发现与运行期目录共用 `CatalogSource`；`cli.ts` 不再直接构造 `DefaultProviderModelFetcher` | 新 Provider 注册一次，运行期与设置页两条路径同时生效 | 保留第二套 Provider 分支：新 Provider 需要改两处 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 跨包移动公开契约并调整依赖方向，同时改动 wire 与设置页发现；会影响部分模型的可选性与设置草稿入口 | 无破坏性操作；更新依赖允许清单与生成制品前确认契约边界 |

- 不新增包；`llm-core` 只保留契约与错误身份，不实现来源查找、失败分类、静态回退、合并、排序或可选性。
- 不处理 alias 归并、max output 推导、区域端点 `thinkingChunks` 特判、图片输入、`tool_choice` 探测或 reasoning 档位元数据。
- 不迁移已保存 Goal 的 `modelSelection` 与快照；本改动只影响新读取的目录、设置草稿与 Provider 接入契约。
- `llm-core` 不引入供应商 SDK、网络调用或目录状态。

## 任务

- [x] //TODO 1. 在 `llm-core` 定义模型元数据、目录来源与错误身份，并补齐中文契约 TSDoc → R1.1；检查：`npx tsc --noEmit`
- [x] //TODO 2. 让 `model-catalog` 迁移到 `llm-core` 契约，删除重复定义并保持现有合并、排序、可选性与降级行为 → R1.2；检查：`npx tsx --test packages/model-catalog/test/model-catalog.test.ts`
- [x] //TODO 3. 在 `model-catalog` 增加复用来源查找与失败分类的发现读取，供设置页在未选模型时使用 → R1.4；检查：`npx tsx --test packages/model-catalog/test/model-catalog.test.ts`
- [x] //TODO 4. 让 `llm-adapters` 只依赖 `llm-core` 契约，并把全部现有 Provider fetcher 映射为 `ProviderModel` → R1.3；检查：`npm run check:dependencies` 与 `npx tsx --test packages/llm-adapters/test/catalog-fetchers.test.ts`
- [x] //TODO 5. 在 openai-compatible 解析中映射 Mistral 富卡片，并对缺失或非法可选字段保持省略 → R2.1, R2.3；检查：`npx tsx --test packages/llm-adapters/test/catalog-fetchers.test.ts`
- [x] //TODO 6. 对齐在线与静态能力事实，生成不可选原因，并保持在线上下文优先与降级语义 → R2.2, R2.4；检查：`npx tsx --test packages/model-catalog/test/model-catalog.test.ts`
- [x] //TODO 7. 扩展 `/api/providers/models` 成功响应并重新生成契约制品，映射容量与可用性标记 → R3.1；检查：`node scripts/generate-contracts.mjs --check` 与 `npx tsx --test packages/browser/test/browser-provider-actions.test.ts`
- [x] //TODO 8. 在连接编辑页增加可搜索的模型浏览，过滤不可用模型、去重并预填容量 → R3.2, R3.4；检查：`npx tsx --test apps/goal-board/test/settings-providers.test.tsx`
- [x] //TODO 9. 处理浏览所需的凭据或端点缺失与目录失败，保持草稿不变 → R3.3；检查：`npx tsx --test apps/goal-board/test/settings-providers.test.tsx`
- [x] //TODO 10. 同步受影响模块的 overview 与 semantics，并更新依赖允许清单与说明 → R1.1, R1.3, R3.1；检查：`npm run check:dependencies` 与 `npm run check:docs`

## 执行记录

- 状态：passed
- 验证：f846cd6e · 2026-11-19T21:59:56+08:00
- 结果：R1.1-R3.4 全部覆盖：npm test 全量通过（3126 项测试 + 101 项脚本测试）；UI harness 61 项、视觉回归 4 项通过；真实 Mistral 探针经 --use-env-proxy 返回 62 个模型，deepseek-v4-1-flash-1017 的 context=1048576 且可选，mistral-embed-2312、mistral-ocr-4、voxtral-mini-2602 均因非文本不可选。
- 未决：无
