---
feature: provider-settings-authority
status: proposed
risk: high
created_at: 2026-11-16
delivered_at: null
supersedes: []
superseded_by: null
---

# 单一设置权威与选择层删除

## 目标与范围

把运行时配置收敛为一份 `<home>/settings.json`（JSONC）并删除具名选择层，使设置界面与手改文件操作同一份字节，改动无需重启即可生效。
不做旧配置与旧 Goal 快照的迁移，不改变协议包划分、wire 边界、协议分发与选择键规则，不改动 Agent Profile，不新增供应商，不引入钥匙串或环境变量凭据引用，不建立 workspace 级设置层。

## 设置文件形状

```jsonc
{
  "providers": {
    "openai": {
      "mistral": {
        "baseUrl": "https://api.mistral.ai/v1",
        "apiKey": "sk-…",
        "models": [
          { "id": "deepseek-v4-1-flash-1017", "contextWindow": 1000000, "maxOutputTokens": 65536 }
        ]
      }
    }
  },
  "selection": { "family": "openai", "name": "mistral", "model": "deepseek-v4-1-flash-1017" },
  "gepa": { "reflection": { "family": "openai", "name": "mistral", "model": "mistral-large-latest" } },
  "context": { "epochLimitTokens": 96000, "compactThresholdPercent": 80 },
  "executionMode": "…"
}
```

`providers` 以 family 作命名空间、以实例名为键，family 必须是已注册的适配器家族；下游键为 `(family, name, modelId)`。

## 用户故事

- **S1** 作为用户，我希望设置界面与手改 `settings.json` 操作同一份字节，以便两种方式都不丢注释、不互相覆盖，且改完立即生效。
- **S2** 作为用户，我希望只用一个文件声明连接、每个连接下的多个模型与默认选择，以便不再在两套配置之间取舍。
- **S3** 作为维护者，我希望删除具名选择层后供应商事实、线格式与选择各归一处，以便新增供应商仍然只改一个适配器文件。
- **S4** 作为维护者，我希望删除选择层不改变已交付的包划分、协议分发与选择键，以便既有 Goal 的协议语义不因配置重构而漂移。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 加载运行时配置 | 唯一来源是 `<home>/settings.json`，环境变量仍是最高优先覆盖，`selection`、`context`、`executionMode`、`gepa`、`workspace` 全部出自该文件 | `npx tsx --test packages/config/test/*.test.ts` |
| R1.2 | S1 | 异常 | `settings.json` 缺失而 `config.toml`、`profiles/` 或 `provider-profiles.json` 存在 | 启动失败并逐个列出旧路径，说明不读取、不迁移、不自动删除 | `npx tsx --test apps/goal-server/test/*.test.ts` 的旧配置拒绝用例 |
| R1.3 | S1 | 异常 | 语法错误、未知字段、容量缺失或非正、同一 family 内重名、引用不存在的连接或模型 | 加载期失败并给出 `file:line:col` 或字段路径，不回退、不估算 | `packages/config/test/*.test.ts` 的校验用例 |
| R1.4 | S1 | 事件 | 通过设置接口修改一个字段 | 只有该字段所在片段被重写，其余字节（含注释与键顺序）不变；写入权限 0600 且原子替换 | `packages/config/test/*.test.ts` 的注释保留断言 |
| R1.5 | S1 | 异常 | 写入时版本令牌与磁盘内容不一致，包括同一 Home 下另一实例或另一 workspace 的并发写入 | 拒绝写入并返回冲突，文件与运行时解析视图都不变，调用方需重新加载后再提交 | `apps/goal-server/test/*.test.ts` 的冲突用例 |
| R1.6 | S1 | 状态 | 文件被外部修改，或设置接口写入成功 | 完整解析成功后热替换解析视图，新建 Goal 与后续调用使用新值，在途 Goal 的既有绑定不变；解析失败时保留内存上一版并暴露可见诊断，绝不回写文件 | 热加载与非法内容用例 |
| R1.7 | S1 | 状态 | 读取设置，或提交省略凭据的写入 | 响应只给"已设置"与掩码；省略表示保留原值；任何响应、Goal、Trajectory、Benchmark 产物与 Diagnostic Trace 不含明文 | web 契约断言 |
| R2.1 | S2 | 事件 | 声明连接并解析供应商事实 | `providers.<family>.<name>` 下 `models[]` 的 `id` 与 `contextWindow` 必填，family 必须已注册；"是否允许覆盖端点"由适配器注册表声明，`packages/config` 不含供应商清单，环境变量与设置两条路径共用同一判定 | `npm run check:dependencies` 与两条路径用例 |
| R2.2 | S2 | 事件 | 声明选择 | 顶层 `selection` 与 `gepa.reflection` 内联 `{family, name, model}`，benchmark role 由 manifest 内联；不存在任何具名选择层、`profiles` 目录、profile 字段或 profile 入口 | GEPA 与 benchmark 的配置用例 |
| R3.1 | S3 | 事件 | 生成 benchmark role 身份或 GEPA 跨边界 `configId` | 由 `(family, name, modelId)` 组成，一致性校验仍拒绝与解析目标不符的断言，不退化为只比较模型名 | benchmark 身份与一致性用例 |
| R4.1 | S4 | 事件 | 冻结与恢复 Goal 模型选择 | 记录 family、name、modelId 与 protocol；恢复时按 name 解析凭据与端点，protocol 仍决定 wire 分发 | 快照往返用例 |
| R4.2 | S4 | 异常 | 选择引用的连接不可解析，或快照为旧的 profile 结构 | 阻断推进并要求重新选择，不回退到其它连接或启动配置 | 恢复阻断用例 |

组合：单一权威读写 → 声明与选择内联 → 身份与快照 → 设置接口与热加载（R1.1–R4.2）；最终验证运行 `npm test`、`npm run check:dependencies`、`npm run check:docs`、`npm run contracts:generate -- --check`。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 以 `<home>/settings.json`（JSONC）为唯一权威：0600/0700、原子替换、按字段路径读改写并保留注释、版本令牌防覆盖；环境变量仍是显式覆盖；删除 `config.toml`、`profiles/` 与 `provider-profiles.json` | 三处权威并存正是"配置已存在却选不到"的成因；按路径修改让界面写入不必牺牲手编辑；设置只放 Home 级，因为 workspace 是 Git 仓库，提交的设置文件会泄漏凭据 | 保留 TOML 权威：Node 侧没有等价的保注释 TOML 编辑库，界面保存要么丢注释要么自写扫描器 |
| 删除具名选择层：`selection` 内联、GEPA 内联、benchmark manifest 内联；消费方身份由 `(family, name, modelId)` 组成 | profile 只允许 `name`、`description`、`[llm]`、`[tui]`，信息量等于一个选择指针，且三个消费者从未共享名字 | 保留扁平的 `selections` 映射：省一次改动，但留下一个只为兼容而存在的层 |
| 供应商事实归适配器注册表：移除 `packages/config` 的供应商清单与端点可覆盖性的厂商特例 | 兑现[协议抽取](../provider-wire-extraction/spec.md) 已声明却未落地的边界，设置面不必硬编码厂商表 | 白名单继续留在 config：新增供应商要改两处 |
| 单一写入口 `GET/PATCH /api/settings`：按字段路径提交并携带版本令牌；首版以可写路径白名单收窄到 `providers` 子树，后续小节只扩白名单；连接测试与在线列模型保留为动作端点 | 多个入口改同一文件会重新长出漂移；先收窄端点等于先造一个 CRUD 再迁回单一入口 | 保留 `/api/providers` CRUD，或两套写入口并存 |
| 边界：不改包划分、wire 包、协议分发与选择键；本 Spec 取代[协议抽取](../provider-wire-extraction/spec.md) R3.1 中"`profiles` 只引用 provider 与 model"一句、[Provider 配置档案](../provider-profiles/spec.md) 的 D1/D6 与 R1.1/R2.2/R4.1/R5.1、[XDG TOML 配置](../xdg-toml-configuration/requirements.md) 的需求 2/3/4；旧配置与旧 Goal 快照都不迁移 | 已交付骨架不变，只更换配置权威与选择形状，协议分发与快照语义因此不受影响 | 与 A/B 并行改动 wire 或适配器的协议分发 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| high | 删除用户手写的配置并改变持久化的选择结构，同时新增一处明文凭据落盘位置；旧配置与旧 Goal 快照均不可恢复 | 首次写入含明文 `apiKey` 的 `settings.json`；确认旧 Goal 快照与旧配置文件按开发期政策丢弃 |
| medium | 按路径读改写与版本令牌在重复键、数组增删、多实例并发写入等边界可能损坏用户文件 | 写入前校验修改结果可解析，失败即放弃写入且不改动磁盘 |
| medium | 热加载在运行期替换解析视图，可能让在途 Goal 中途改用新连接或读到半写状态 | 仅在完整解析成功后替换视图；写入走临时文件加 rename |

不得在 wire 包内新增配置读取或供应商分支；`packages/config` 不得依赖 `model-catalog` 或 `wire-*`（R2.1）。不得静默回退：旧配置文件、未知字段、不可解析连接都必须失败并指明原因（R1.2、R1.3、R4.2）。不得自动迁移或自动删除旧文件（R1.2）。不得让界面写入重排未被修改的区域（R1.4）。

## 任务

- [x] //TODO 1. 建立 `settings.json` 读写层：JSONC 解析与行列诊断、原子写、按路径保注释修改、版本令牌 → R1.3、R1.4、R1.5；检查：config 读写与诊断测试
- [x] //TODO 2. 用单一设置加载器替换 TOML 与 Profile 加载，收敛 selection、context、executionMode、gepa、workspace，并在加载期完成声明校验与选择解析 → R1.1、R1.3、R2.1、R2.2；检查：设置加载与校验用例
- [x] //TODO 3. 旧配置存在时的启动失败与路径提示，不做读取、迁移或删除 → R1.2；检查：启动拒绝用例
- [x] //TODO 4. 供应商事实迁入适配器注册表，删除 config 的供应商清单与端点可覆盖性特例 → R2.1；检查：依赖检查与两条路径用例
- [x] //TODO 5. 消费方身份改为 `(family, name, modelId)`：benchmark role 与 GEPA 跨边界 `configId`，保留一致性拒绝语义 → R3.1；检查：身份与一致性用例
- [x] //TODO 6. Goal 选择改按连接名解析，保留 protocol 分发与恢复阻断 → R4.1、R4.2；检查：快照往返与阻断用例
- [x] //TODO 7. 组合根热加载：文件监视、解析成功后替换视图、非法内容保留上一版并暴露诊断 → R1.6；检查：热加载用例
- [x] //TODO 8. `/api/settings` 读写端点：版本令牌、可写路径白名单、凭据脱敏与省略保留 → R1.4、R1.5、R1.7；检查：路由契约与冲突用例
- [x] //TODO 9. 设置页改为单一设置面：分区导航、字段路径编辑、冲突与诊断呈现 → R1.4、R1.6；检查：goal-board 交互测试
- [x] //TODO 10. 删除 provider-profiles 存储与 profile 残留，同步 config、llm-adapters、goal-server、goal-board 概览与语义表 → R1.1、R2.2；检查：`npm test` 与 `npm run check:docs`

剩余任务的写集合相互重叠：`GoalModelSelection.profileId`、受管存储、Web 契约与模型选择器是同一套代码。执行顺序应为 `//TODO 8` → `//TODO 9` → `//TODO 10` → `//TODO 6`；`//TODO 7`（热加载）只依赖设置加载器，可与上述任一步并行。

## 执行记录

- 状态：implemented
- 验证：根与 `apps/goal-server` 的 `tsc --noEmit` 干净；`packages/config` 52、`packages/llm-adapters` 43、`packages/llm` 23、`packages/browser` 161、`apps/goal-server` 115、`benchmarks/context` 4、GEPA 53 全部通过；`contracts:generate -- --check` 产物为最新；`npm run check:dependencies` 637 源文件通过；`benchmarks` 的 34 项类型错误与 `dev` 逐条相同
- 结果：设置文件读写层与单一加载器落地，`toml-config.ts` 与 profile 加载删除，旧布局拒绝启动，端点可覆盖性归适配器声明，消费方身份改为 `family/连接名`；GEPA 与 Python 边界的 `profileName` 字段名保留，取值改为连接身份
- 未决：`packages/runtime/test/program-interruption.test.ts` 的 `action_recovery` 与 `action_approval` 之差在 `dev` 上已存在，与本次改动无关；`benchmarks` 的 34 项类型错误同为既有问题
