# Spec Writing 概览

本模块拥有原生 Spec Mode 的固定写作资产与桌面计划草案校验。写作规则、决策探针与模板来自固定上游 LazySpec 提交，随发行物一起提供；来源、哈希与摘录说明见 [provenance](provenance.md)。

## 职责

| 能力 | 说明 |
| --- | --- |
| system message 片段 | 把本 Run 的写作环境约束与固定上游资产组装为一段稳定文本 |
| feature 名称校验 | 只接受与上游 plan 校验一致的 ASCII 名称，长度不超过 100 |
| 提交工具身份 | 固定 `system_submit_spec` 身份，供模型输出契约与 Runtime 共用 |
| 草案约束 | 统一正文长度上限、`status: proposed` 与风险等级要求 |

## 数据与状态

本模块没有持久化状态。`buildSpecWritingSection()` 在进程内缓存资产文本；缓存只影响读取开销，不改变输出内容。

## 使用边界

- 资产只在 Spec Run 的 system message 中装配；普通 Run 不加载。
- Desktop 通过 `validateSpecPlanDraft` 在内存中校验提案草案的段落结构、编号关联和文档预算。校验结果携带有界问题码，来源语义以固定版 plan 检查的测试对照为准。
- 本模块不决定保存路径、终态或恢复行为；这些由 Runtime 与 Storage 拥有。
- 本模块不修改 Goal、消息、队列或任何文件。

## 限制

- feature 名称只按上游 plan 校验规则判断；它不是文件路径校验。
- 上游仓库在固定提交没有提供许可证文件；再分发前需单独确认授权。
