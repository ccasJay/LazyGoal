---
feature: spec-mode
status: superseded
risk: medium
created_at: 2026-11-22
delivered_at: null
supersedes: []
superseded_by: native-spec-mode
---

# Spec Mode 原生接入 LazySpec

> [!NOTE]
> **已替代（Superseded）**：本规范已被 [specs/native-spec-mode/spec.md](../native-spec-mode/spec.md)（`native-spec-mode`）替代。当前 Spec Mode 设计、契约与实现以 `specs/native-spec-mode/spec.md` 为准，本文件仅作为历史背景保留。

## 目标与范围

以 Spec Mode 承接现有 Plan Mode 入口，加载上游 LazySpec 规则，收集需求并在当前 Goal 生成一份通过校验的 `spec.md`，同时优化通用 `ask_user` 交互。
首版止于生成并展示待审阅的规范。规范审批、实施、功能验收、Git 交付、多 Spec 编排与 Memory 写入留待后续。

## 结构图

```mermaid
flowchart LR
    User["用户"] -->|"开启 Spec Mode、描述需求"| Board["Goal Board"]
    Board --> Runtime["Goal Runtime"]
    Upstream["随包发布的 LazySpec 写作资源"] --> Prompt["Prompt Bundle 的 system 层"]
    Runtime -->|"Spec Mode"| Prompt
    Prompt --> Model["LLM"]
    Model -->|"针对实质分歧声明交互"| Ask["ask_user"]
    Ask -->|"问卷或快捷操作"| Board
    Board -->|"提交选择或文本"| Runtime
    Runtime -->|"恢复并交付结构化回答"| Model
    Model -->|"提交规范草稿"| Runtime
    Runtime -->|"保存并校验"| Spec[("Goal 目录中的 spec.md")]
    Runtime -->|"生成成功与全文入口"| Board
    Runtime -.->|"草稿待修订或环境阻塞"| Board
```

## 用户故事

- **S1** 作为发起变更的用户，我希望在 Spec Mode 中澄清需求并生成单份规范，以便查看方案和验收标准。
- **S2** 作为回答 Agent 问题的用户，我希望直接选择快捷操作或输入自己的回答，以便用最少操作表达决定。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 用户从现有模式入口启用 Spec Mode，或在可续接 Goal 中输入 `/spec` | 在首轮或下一轮启动 Spec Run。下一轮预约只消费一次，普通 Run 继续直接处理请求。 | Runtime 模式回归和 Playwright 验证首轮、续接、重复预约和普通 Run。 |
| R1.2 | S1 | 状态 | Spec Run 需要模型推理 | 在 system prompt 装配上游路由与 `writing-spec` 所需规则。允许只读调查，在影响范围、设计或验收的决策处通过 `ask_user` 询问，复用已有回答继续起草。普通 Run 的 system prompt 不加载该流程。 | 捕获 Decide 与 Think 的实际模型请求，覆盖模式差异和恢复。端到端验证基于回答收敛规范。 |
| R1.3 | S1 | 事件 | Agent 提交完成的规范稿 | 通过受限写入入口保存至 `goals/<base64url(goalId)>/spec.md`，使用上游 plan-stage 校验。通过后结束 Spec Run，Goal Board 展示 `View spec`，可读取完整文件。文件保留 `proposed` 状态，工作树不产生规范副本。 | 用同一工作区的两个 Goal 验证文件隔离、校验通过、重启回读、全文与文件一致及工作树未改变。 |
| R1.4 | S1 | 异常 | 上游资源或校验工具不可用、草稿不合格、保存失败或文件与记录版本失配 | 报告原因并保留安全保存的草稿与进度。可修订的草稿继续起草，环境故障或版本冲突按明确阻塞处理。未校验的版本不得作为生成结果，越界或冲突写入不得覆盖文件。 | 覆盖资源缺失、上游校验拒绝、存储故障、逃逸符号链接、版本冲突及恢复后的结果核对。 |
| R1.5 | S1 | 状态 | Spec Run 从启动推进到生成结果 | 业务工具保持只读，额外写入仅限当前 Goal 的规范文件。问答和生成成功均不得授权实施或触发下一次执行。 | Runtime 覆盖业务写入拒绝、问卷回复、重复响应及生成完成均未触发实施。 |
| R2.1 | S2 | 状态 | LLM 调用 `ask_user` 提交一条简短的单选决策 | 支持显式的快捷操作形态。客户端在输入框上方渲染紧凑操作栏，点击预设项立即提交。需要自定义回复时，可声明一个常驻的单行输入，用户显式提交非空内容。问卷形态继续支持多题和多选，每题最多三个预设选项，并保留常驻自定义输入。 | 用模型工具契约和 UI harness 覆盖快捷提交、键盘、常驻输入、空白拒绝及原问卷回归。 |
| R2.2 | S2 | 状态 | 等待回复、页面重载或结果待核验 | Runtime 保存待回答内容。提交使用当前 Run、请求和选项身份，重复提交只结算一次；结果不明时沿用原请求核验，过期请求、越界选项和无效文本明确拒绝。 | Runtime 与 Playwright 覆盖重启恢复等待、失联核验、重复响应及无效请求。 |

组合：`/spec` → 只读调查与决策提问 → 重载后回答 → 保存并校验 → 打开完整规范。通过隔离项目端到端验证，并运行 `npm test`、`npm run check:docs` 和契约生成一致性检查。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 随 Prompt Bundle 发布同一上游提交的 `using-lazyspec`、`writing-spec` 及所需资源。宿主在 system 层声明当前模式、工作区根目录、Goal 规范位置和生成终点。遇到实际接入阻塞时才适配，记录来源与差异。 | 直接复用上游规则，显式表达 LazyGoal 的宿主边界。 | 独立维护一套改写版规则。 |
| `ask_user` 提供问卷和受约束的快捷操作。LLM 声明问题、选项和是否提供文本输入，客户端负责渲染，Runtime 校验和持久化结构化回答。 | 复用同一交互与恢复通道，回答本身只表达用户输入。 | 可执行的模型 UI 描述或按按钮文案赋予权限。 |
| 每个 Goal 持久化一份 `spec.md`，由 Storage 的 Goal 目录规则推导路径，Runtime 记录对应 Run 和版本。上游校验读取 Goal 文件，项目调查的根目录仍为工作区。 | 生成、展示与恢复使用同一文件，后续 Run 可读取现有规范。 | 工作树中的第二份规范文件。 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 涉及模型输入、Web 交互和 Goal 文件持久化。写入限定在当前 Goal 的固定文件，需验证隔离、并发和恢复。 | 持久化入口生成目标路径，模型不提供绝对路径。 |

## 任务

- [ ] //TODO 1. 用 Spec Mode 承接模式入口并在 system prompt 加载上游写作规则 → R1.1、R1.2；检查：模式与模型请求定向测试
- [ ] //TODO 2. 让 ask_user 支持快捷选择和常驻文本输入并复用等待与核验 → R2.1、R2.2；检查：交互契约与 UI harness
- [ ] //TODO 3. 在 Goal 目录受限保存并校验规范，完成后提供全文入口 → R1.3、R1.4、R1.5；检查：存储隔离与运行时定向测试

## 执行记录

- 状态：未执行
- 验证：-
- 结果：-
- 未决：无
