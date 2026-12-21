# Prompt Bundle

本包拥有当前唯一的 Prompt 模板真源、Bundle v1 Manifest、具体 Section 定义、默认 Renderer 装配与 Runtime GoalProtocolValidator 适配。渲染机制归 [Prompt 渲染](../../prompt-renderer/README.md)；本包只提供当前内容与默认组合。公开入口是 [src/index.ts](../src/index.ts)。

## 模板真源与 Manifest

全部 `.njk` 资产位于本包 `src/` 下的固定子目录，并由 [`DEFAULT_PROMPT_TEMPLATE_ASSETS`](../src/default-bundles.ts) 以稳定 ID 与其 `sourceUrl` 声明；[`createDefaultPromptBundleRenderer`](../src/default-bundles.ts) 在启动期按 URL 读取、LF 规范化并 eager compile 这些资产，再从任意工作目录都可加载。模板 ID 含组件版本（如 `global-overview@1`），开发阶段按当前协议原位更新内容；Worker 构建副本与测试基线保留派生/对照身份，不成为第二真源。

[`PROMPT_BUNDLE_V1_MANIFEST`](../src/default-bundles.ts) 是当前唯一 Manifest：三个固定 slot 依序为 Global Overview → Profile → Phase Protocol，Phase Protocol 同时映射 Decide 与 Think 模板；Bundle、Memory、模型上下文与联合检索协议必须同时使用 v1。默认工厂在装配前用 [`createDefaultPromptBundleProtocolValidator`](../src/default-bundles.ts) 校验唯一当前组合，任何额外版本或协议组合在默认路径被拒绝。

Decide 与 Think 共用的 [Global Overview](../src/global-system-prompt/global-overview@1.njk) 持有全局回复语言规则：优先遵循用户明确指定的输出语言，否则跟随当前输入的主要交流语言；代码、引用和工具输出不决定回复语言，协议值与代码标识符保持原样。

[Decide](../src/step-prompt/agent-decision@1.njk) 复用全局授权与恢复约束，允许模型自行安排调查、修改与验证。工具示例仅在本轮已声明对应能力时适用。模型根据 `progress.requestedChecks` 识别待核对的要求，单独判断构建和测试结果。在用户明确给出验收条件时，要求模型逐项核对当前可验证的证据，区分已通过、未通过和证据不足。阶段条件只适用于该阶段，不能替代用户要求。模板解释如何通过阶段条件指定检查、读取 `progress.acceptance` 与 `progress.criteria` 的状态、趋势并安排剩余预算；`progress.acceptance` 中的项目发现候选是未授权执行且未验证的建议，不是用户要求或完成凭据。[Runtime](../../runtime/src/completion-review.ts) 决定是否在提交答复前反馈缺口，模型可继续操作或明确报告未验证部分。同一 Working Context 的 `progress.assessment`、`progress.risk` 与 `progress.acceptance` 是 Runtime 从已提交事实派生的只读摘要、有界风险提示与 Goal 级条件摘要；模板不复制这些字段、不设定固定探索轮次或进度比例门槛，模型仍以当前证据与剩余预算决定下一步。模板提示：出现 `execution.finalization` 时优先完成关键验证、保留已有工作交付物，并自主选择继续修复、验证或给出准确的部分最终答复；`execution.resume` 描述最新归档的先前 Run 而不是当前交付状态，用于不重复探索地继续未完成工作。Runtime 不强制停止，也不因这些提示改变预算、推理档位、输出上限或调用次数。

## 动态 Section 定义

[`createDefaultDynamicSectionRegistry`](../src/default-dynamic-sections.ts) 定义默认 Bundle v1 的五个动态 section：`run_mode`、`goal_plan`、`authorized_tools`、`working_memory`、`goal_context_navigation`，分别投影 Goal 意图与当前阶段状态及本次请求允许的系统工具、GoalPlan、授权工具、Working Memory 与目标工作导航。注册表与渲染入口按定义遍历，不按 section ID 分支；新增 section 只需增加定义与模板资产。

[授权工具提示](../src/prompting/authorized-tools@1.njk) 在 Decide 中区分有效授权总数和本次已暴露数量。尚有未暴露工具且缺少所需能力时，先用 `system_find_tools` 按操作查询，再依据后续声明发起调用。只有已暴露的工具进入定义列表；Think 仅供参考，检查点不提供工具目录。请求交付文件时，写入工作区不代表已发送聊天附件。

正文定位用 `search_code`，文件名用 `find_files`。搜索不完整时按[工具返回的原因](../../tools/notes/overview.md)选择下一步；仅在同时暴露 `read_file` 时提示按行核对已知大文件。不提示通过 PTC 调用未暴露的读取、搜索或 Shell 工具。

## 协议适配与限制

`createDefaultPromptBundleProtocolValidator` 只接受 `structured@1 + trajectory-layered@1 + bm25-lite@1 + Prompt Bundle v1`，不提供默认值、迁移或回退。本包不读取历史 frame、不组装请求、不调用模型；Section 差异计算与请求组装由 Agent 侧消费者完成。当前支持范围不因拆包扩展。

## Context Epoch 提炼

`context-compaction@1` 是本包拥有的阈值提炼提示词模板，经 `renderContextCompactionPrompt` 按需读取并编译，不进入 Bundle Manifest：它不属于任何执行阶段的 system prompt，也不产生动态 section。模板只接收 Goal 意图、已批准目标、即将移出的历史与保留的近期交互；它要求模型保留已验证发现、未解决问题、仍生效的决策与理由及已有事件引用，注明输出截断，并说明可按需展开合格的文件读取观察。模板禁止发明事实或引用，并把输出限制为严格短于被替换历史。正文以变量值传入，模板语法不会被二次执行。


## Spec 写作片段

Spec Run 的 system message 追加固定上游提交的写作规则、决策探针与模板；普通 Run 不加载。`run_mode` 动态 section 同时投影 `runPurpose` 与受限系统工具列表。

[自主决策](../src/step-prompt/agent-decision@1.njk)。普通 Decide 可直接回答、调用工具或提交独立业务动作批次。控制工具单独调用，不为探索设轮次和进度比例门槛。
