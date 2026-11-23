---
feature: native-spec-mode
status: proposed
risk: high
created_at: 2026-11-23
delivered_at: null
supersedes: []
superseded_by: null
---

# 原生 Spec Mode

## 目标与范围

用户可在同一个 Goal 中多次发起需求收集，每个成功的 Spec Run 生成一份独立的 `spec.md`，并可逐份查看。
首版范围到草案落盘为止，现有 `ask_user` 契约和行为原样复用。

## 结构图

```mermaid
flowchart LR
    U["用户"] --> B["Goal Board"]
    B --> R["现有 Run"]
    R --> P["System prompt · LazySpec 写作路由"]
    P --> M["模型"]
    M <-->|"关键问题与回答"| Q["现有 ask_user"]
    Q <--> B
    Q -.->|"重启后继续等待或接续"| R
    M -->|"提交草案正文"| V["上游 plan 校验"]
    V -.->|"正文有误，返回修正项"| M
    V -->|"有效草案"| C["Runtime Run 提交"]
    C -->|"按 Run 保存"| S[("Goal 下各 Run 的 spec.md")]
    C -->|"确认落盘后提交终态"| R
    C -.->|"中断后按原提交恢复"| R
    R -->|"仅已提交草案可查看"| B
```

## 用户故事

- **S1** 作为 Goal Board 用户，我希望发起可恢复的一轮需求收集，以便在生成规范前澄清关键决策。
- **S2** 作为 Goal Board 用户，我希望在一个 Goal 中保存并逐份查看多份规范草案，以便独立审阅不同需求。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 用户在可开启新一轮的现有手动 Goal 中提交 `/spec <需求>` | 以需求正文启动一个 Spec Run，将写作目的绑定到该 Run；重试同一输入按现有输入回执结算。空需求和当前仍有未结算 Run 的提交均未开启新 Run | Goal Board 到 Runtime 的入口测试覆盖首次提交、空输入、忙碌和同身份重试 |
| R1.2 | S1 | 状态 | Spec Run 发起模型请求或从等待恢复 | 在实际发送的 system message 中加载固定上游版本的写作规则和模板，由模型结合已知上下文只就会改变范围、验收或架构的缺口调用现有 `ask_user` | 捕获决策请求、重启后的请求与随后普通 Run 的请求并对照；覆盖需求已充分的场景 |
| R1.3 | S1 | 普遍 | 用户通过现有问卷作答、整体回复或跳过 | 沿用原工具声明、参数及结果、回执、分页与部分作答、界面和恢复语义；上下文中仍有实质缺口时，模型可经同一工具继续澄清 | 跑现有各层问答回归；从 Web 实测重启后继续回答及迟到回复隔离 |
| R1.4 | S1 | 状态 | Spec Run 尝试调查、调用业务工具或直接宣告完成 | Runtime 只允许现有授权范围内明确标记为只读的业务工具和必要系统工具；直接完成不能绕过产物保存，写作规则与权限都跟随当前 Run | 检查工具发现和实际执行两道入口；验证直接完成、通用写入和执行命令均无法推进，普通 Run 权限恢复原状 |
| R2.1 | S2 | 事件 | 模型提交完整草案正文 | 校验通过后由 Storage 原子写入当前 Run 在 Goal 下的 `spec.md`。Runtime 确认落盘后经现有提交链路写入 `run_completed`、产物引用和终态快照，Goal Board 据此提供只读入口 | 从真实 Web 入口发起、回答、保存、刷新后查看；对照正文、物理路径、已提交引用和 Run 终态 |
| R2.2 | S2 | 异常 | 草案格式错误、落入上游 legacy 判定、状态并非 `proposed`、风险等级无效，或校验依赖不可用 | 正文问题反馈给模型修正；缺依赖时在启动前给出明确错误；各路径均无已提交产物 | 用有效样本、缺元数据样本、坏结构样本、`delivered`、空状态、空风险与缺依赖分别验证 |
| R2.3 | S2 | 异常 | 在持久化提交、写文件或结算期间中断，或者目标路径已有文件 | 同一提交按持久化身份和正文摘要恢复；仅认领已记录且内容匹配的文件，冲突时保留原文件并报告错误；已提交终态的重试返回原结果 | 对提交记录、文件写入、终态快照和回执分别注入故障，重启并核对文件、身份和结算次数 |
| R2.4 | S2 | 事件 | 用户在同一 Goal 成功完成多次 Spec Run，包括使用相同 feature 名 | 每次产物按自己的 Run 身份保存，刷新或开启普通 Run 后可逐份打开已提交草案 | 在同一 Goal 连续生成两份同 feature 草案，刷新后按各自 Run 打开并对照正文 |
| R2.5 | S2 | 状态 | 取消与终态提交竞争 | 沿用 Runtime 的 Goal 写入门禁裁定先后。先受理取消时，未提交文件不进入可查看列表；先提交终态时，草案保持可查看 | 注入文件已写但终态未提交的取消，并覆盖终态先提交的反向顺序 |

组合：Goal Board 启动、问答重启、保存、刷新查看、发送下一条普通消息（端到端与 `npm test`）。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 采用单轮 `/spec <需求>` 入口，复用现有输入回执和 Run 生命周期，把写作目的放在可恢复的 Run 上 | 问答跨重启保留当前工作目的，结束后继续使用普通对话 | Goal 级常驻开关，以免一次写作持续改变后续消息语义 |
| 固定 LazySpec 上游提交 `618cf1baccab7e7948cf1606a8080cd928816b42`，随发行物提供 `writing-spec` 的决策探针、模板和写作所需策略，经 system prompt 装配；首版从当前 Goal 收集上下文，项目记忆、废弃规范扫描和审批转交留待后续路由接入 | 上游负责写作规则，LazyGoal 负责入口、交互、权限和保存；重启后规则来源可定位 | 运行时拉取最新版或手工重写上游规则 |
| 复用上游 Python 检查器的 plan 内容校验，传入由合法 feature 名构造的逻辑路径；LazyGoal 校验原生草案的必需状态，并在启动前检查解释器与检查器 | 上游结构规则、草案发布约束各有一个所有者；逻辑路径满足上游检查，物理路径由 Storage 决定 | 在仓库创建影子文件，或在 TypeScript 维护第二套内容校验 |
| 每个 Spec Run 发布一份草案，`(goalId, runId)` 是产物身份；Storage 复用 `runDirectory(...)/spec.md`，Goal Board 从当前和历史 Run 的已提交产物引用派生列表 | 同一个 Goal 可累积草案，相同 feature 名无需占用同一个文件，也无需维护另一份索引 | 由模型指定路径，或用 feature 名当存储键 |
| 模型仅提交正文；Runtime 复用 Goal 写入门禁、Run checkpoint 和终态回查，按提交身份持久化可重放的正文或引用及其摘要，Storage 以不覆盖方式发布文件 | 文件先落盘，Runtime 负责唯一终态；普通完成审查无需再次决定 Spec Run 的终态 | 独立 Spec 状态机、依赖文件存在来推断完成 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| high | Spec Run 涉及模型工具授权、宿主持久化和进程中断恢复 | 将写入限制在当前 Goal 下当前 Run 的固定文件；跨 Goal 写入、覆盖既有产物以及执行生成的任务均超出首版授权 |

## 任务

- [x] //TODO 1. 从现有 Goal 发起并恢复一次写作 Run，将固定版本 LazySpec 接入其 system prompt → R1.1、R1.2；检查：入口和请求装配测试
- [x] //TODO 2. 用现有问答完成需求澄清，并在运行时限定 Spec Run 的工具能力 → R1.3、R1.4；检查：问答和授权边界测试
- [x] //TODO 3. 校验并持久化当前 Run 的草案，复用 Runtime 结算并从 Goal Board 查看同一 Goal 的各份已提交草案 → R2.1、R2.2、R2.3、R2.4、R2.5；检查：写入、重复提交与取消竞争测试

## 执行记录

- 状态：已实现，等待用户验证合并
- 验证：`npx tsc --noEmit`、`npm run contracts:generate -- --check`、`npm run check:docs`、`npm run check:dependencies` 通过；storage/browser 444、model/prompt 246、runtime 668（1 项既有失败）、goal-server 140、goal-board 323/325（2 项既有失败）通过
- 结果：真实模型 Web 验收完成两次 Spec Run，两份草案按 Run 列出并在刷新后逐份打开；固定上游检查器覆盖有效草案、缺章节、非 proposed、空风险与无 frontmatter；取消后未提交文件不进入列表
- 补充：终态提交按提交身份认领已追加但未提交的 `run_completed` 与 `context_epoch_closed`，失败后重启不重复写入。本次追加新终态时边界照常推进，读取视图只保留该 Run 最后一种终态类型；更早的不同类型终态事实留作审计，Activity 仍能读取取消事件。首次提交与恢复共用草案结算流程；草案读取补齐非法身份与缺失产物边界；普通 Run 的 `run_mode` 投影不携带写作目的；模型执行基线更新为 Spec Mode 模板来源差异，全部请求场景未变
- 补充验证：全量回归 3118/3121，失败为既有问答组件 2 项与既有 pendingStop 1 项；runtime 673/674（同一 pendingStop）、storage/browser 446、model-context 102、model-execution 基线 2、prompt/model-view/prompt-renderer/model-request 100、goal-server 140、goal-board 323/325（2 项既有失败）通过；`npx tsc --noEmit`、`npm run contracts:generate -- --check`、`npm run check:docs`、`npm run check:dependencies`、`git diff --check` 通过；Mutator（browser-run-spec、run-spec-store）14/14，Dryer 无新增重复
- 未决：上游仓库在固定提交没有许可证文件，再分发前需确认授权；旧 `specs/spec-mode` 提案仍保留
