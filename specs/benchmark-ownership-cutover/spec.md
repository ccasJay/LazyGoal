---
feature: benchmark-ownership-cutover
status: proposed
risk: medium
created_at: 2026-12-13
delivered_at: null
supersedes: []
superseded_by: null
---

# 产品 Benchmark 原地切换与优化器解耦

## 目标与范围

根目录 `benchmarks/` 保留原路径，切换为产品实测入口。不新建 `product-benchmarks/`。维护者随后确认首例尚未实现，授权从已有的本地 WDIO 重连场景移植首例；保留 `board-sse-reconnect` 场景标识和断线/恢复断言。GEPA、Harness2 及新产物继续受到支持；优化用的小任务集与评分归 `prompt-evaluation/`，不由产品实测供分。

本提案核对的 `dev` 基线为 [`4fbd6288`](https://github.com/ccasJay/LazyGoal/commit/4fbd62888e388bf3ec283889fb85d3844d017bc9)。首例使用已验证的本地提交 `759844f` 作为场景来源，而不是覆盖已有产品用例。新入口为 `npm run benchmark:board-sse-reconnect`，实际动作继续由 Desktop UI Harness 拥有。未访问用户电脑。

实施不恢复真模型优化，不修改或清理本机或云端的 LazyGoal Home、历史运行、产品快照或证据目录，也不改变产品执行、授权、Provider 配置语义或默认 Prompt。

## 验收标准

| ID | 验收项 | 可观察结果 |
| --- | --- | --- |
| R1 | 优化器脱离第三方任务 | GEPA、Harness2 以 LazyGoal 自有任务集接受经过验证的候选和评估结果。训练、验证、留出任务显式互斥；未知、重复、遗漏任务或切分失败均报错，不回退整份清单。留出只用于最终核验，不参与候选生成和选择。 |
| R2 | 故障与产物语义 | 测试替身用实际渲染后的候选区分正反例；按真实断言评分，不根据候选名硬编码分。任务失败、取消和基础设施错误分别记录；没有已提交的健康证据就不记零故障。新产物可由原有 `status/report` 读取；Harness2 的 `apply` 仍是显式动作，验收只在临时 worktree 执行。 |
| R3 | 保持执行门禁 | `lazygoal eval prompt` 与两套优化器的 `start/resume/worker` 保持现有不支持语义，退出码仍为 `1`；不启动 Worker、不调用模型、不回退旧装配。`gepa reflect/resolve-models`、`gepa.reflection` 的配置校验、模型角色隔离和诊断保持不变。 |
| R4 | 切换后可复用首例 | 通过新的显式命令运行首例；沿用原型场景标识及正确性断言。记录同构建、同平台和同输入的基线与验证结果；脚本模型与真实模型、Chromium 与原生 WebView 分开标识。不用不同环境的时延做回归判断。 |
| R5 | 产品与默认回归隔离 | `benchmarks/` 仅含产品实测及其使用说明；桌面操作、测试夹具和探针复用实际拥有它们的入口，不维护第二套场景。默认回归保留明确归位的纯逻辑测试，不构建或启动首例、不运行性能采样。原生 Linux 启动预览保持原有验证。 |
| R6 | 有限删除 | 仅从源码树移除 SWE-bench、GAIA、ALFWorld、TUA-Bench、Context 配对研究评测及其专属接线，以及过时的受版本控制的优化报告；只有没有现行产物消费者的旧报告读取代码才删除。不增加旧报告兼容层，不保留已无消费者的历史实现。保留产品机制测试和优化器当前产物读写。 |

## 阶段一：先解耦优化器并替换评估输入

- [x] //TODO 1. 将 [通用评估层](../../prompt-evaluation/engine/) 从 `benchmarks/` 移到 `prompt-evaluation/engine/`。迁移现有协议、runner、候选校验、结果记录、模板白名单及反思/模型桥；只迁实际仍需的错误类型、重试和测试。以 [CLI 分发](../../bin/lazygoal.cjs) 与两套优化器的真实调用方核对，不搬第三方领域适配、Docker Worker 框架或产品 Runtime。调整 GEPA 由 [`benchmarks/` 猜仓库根](../../prompt-evaluation/gepa/src/lazygoal_gepa/controller.py) 的检查，显式工作区优先，不改变既有运行数据路径。
- [x] //TODO 2. 在 `prompt-evaluation/tasksets/` 用最小中性任务集替换优化输入。建议从工具决策、阶段错误修复、无证据不宣称完成取材，固定少量互斥的训练、验证和留出任务。复用 [现有 Decide 判据](../../packages/agent/test/decision-guidance-eval.ts) 时，把单步判分标为单步；Harness2 需要轨迹时，单独用受控 Runtime 场景出具已提交事实。去掉 Harness2 的 [SWE Profile 和验证回退](../../prompt-evaluation/harness2/src/lazygoal_harness2/models.py)，替换只识别 `instanceIds` 的 [子集过滤](../../prompt-evaluation/harness2/src/lazygoal_harness2/loop.py)。只提炼 旧过程故障分类 中仍有消费者的部分，任务成功由独立断言判断，不拿非空补丁或 `completed` 当成功。
- [x] //TODO 3. 验证 R1–R3。离线贯通两套优化器的候选、评估记录和新产物读取，覆盖分区错配、失败/取消与显式 `apply`。`gepa reflect` 使用注入的替身校验接口和角色隔离，不访问实际模型。跟踪现行报告读写调用方，分清当前结果的验证器与仅为旧套件报告存在的读取分支。阶段通过前不删旧套件。

## 阶段二：移除已确认套件，原地切换目录

- [x] //TODO 4. 定位并锁定首例（R4–R5）。已有入口和布局能用则不改；产品入口维护输入、采样及报告。若首例使用 Desktop WDIO，启动、隔离和操作继续由 [UI Harness](../../apps/desktop/README.md#固定回归) 负责。固定回归与性能实测确实经过同一场景时复用同一执行函数、各自决定运行频率；不为统一目录把运行过程复制一份。
- [x] //TODO 5. 删除 SWE-bench、GAIA、ALFWorld、TUA-Bench 的适配器、任务、专属评分与依赖（R6）。同时退役 GEPA 的 TUA 专用预检、留出和跨套件对照分支，以及 `gepa inspect-tua`、`gepa audit-tua-candidate` 入口。删除 Context 的 SWE 来源以及非 SWE 的配对研究评测，包括专用任务集、配对运行、评分、报告和对应入口；继续保留 Context 检索、跨 Run 历史回读、等待恢复及提交证据回归。位于旧目录的产品机制用例归回实际模块。先把 [model-context](../../packages/model-context/test/model-inference-projector.test.ts) 与 [model-request](../../packages/model-request/test/prompt.test.ts) 的 ALFWorld 测试绑定换为中性夹具，再更新 旧评测专用生成契约 及 [目录中的 RPC/Sidecar 条目](../../contracts/catalog.json)；保留通用 Contract、ACP 和产品快照/轨迹接口。
- [x] //TODO 6. 同一阶段撤掉已退役的 `eval/grade/load` 分发、CLI 帮助、npm 及 Python 旧 smoke/e2e、专属依赖和文档。各项报告删除前核对 Git 跟踪范围与现行引用；只删明确过时的跟踪优化报告和仅服务这些报告的读取代码。旧报告读取或迁移不作为验收要求；用户磁盘上的一切历史材料原样保留。
- [x] //TODO 7. 原地切换 [根目录说明](../../benchmarks/README.md)、[测试发现](../../scripts/run-regression.mjs)、[文档检查](../../scripts/check-docs.mjs)、[依赖检查](../../scripts/check-dependencies.mjs) 和 [CI 安装及缓存路径](../../.github/workflows/ci.yml)。已迁走的 TS/Python 测试显式接入确定性回归，不依赖原 `benchmarks/<suite>/test` 扫描。首例若能复用根目录或 Desktop 的锁定依赖，就移除旧评测的独立 package/lock；首例若已有独立依赖，则保留必要清单与锁，只在显式产品实测中安装。保留优化器的 Python 锁和测试。默认 CI 及 `npm test` 不触发产品采样。

## 验证与回退

1. 阶段一以显式任务分区、受控基线与候选、拒绝路径、新结果读写和禁用命令回归作为交接条件。验证源码和测试没有靠第三方套件的识别名、全量任务或补丁形状驱动中性评分。
2. 阶段二用首例原命令验收输出，记录精确提交、构建、平台、输入和报告。对照迁移前后用例列表与断言，报告保留、迁移、退役的覆盖，不以总测试数代替覆盖核对。运行契约生成校验、文档/依赖检查、默认 `npm test`、产品构建与既有 Linux 原生预览。逐项核对默认入口在没有旧锁文件、旧题库及 Context 研究评测依赖时仍通过、未启动性能采样；TUA 专用命令和 Context 配对入口不再出现在帮助和分发中。
3. 删除前记下可复现的旧提交及依赖锁。切换失败只回退阶段二，保留已验收的解耦成果；不重写或清理任何用户数据。任何重开真实优化执行的提案另立任务。

## 执行记录

阶段一在精确 dev 基线的独立分支完成。定向证据包括 Prompt Evaluation TypeScript 57 项、GEPA Python 200 项及 Harness2 Python 11 项；覆盖实际 Prompt 渲染后的正反例、所选任务核验、失败与取消、现行产物读取、临时 worktree 的显式 `apply` 及禁用命令。离线替身不验证生产 Worker 或真实模型。全量回归与产品检查不在本条定向结论内。

切换前的覆盖保护：换掉两个产品测试中的 ALFWorld binding，三个 Context 检索和历史证据用例已归入 model-context；定向覆盖 58 项。随后获授权进入阶段二。Node 22.22.2 下，候选与未改动 dev 的全量入口均被相同 13 个生成校验器漂移拦住，生成品未改；Web 和 sidecar 已单独构建验证。

阶段二用同一重连场景在 Dot 的 Chromium 上走生产 Board、Desktop HTTP/SSE 与 SQLite，Worker IPC 使用测试替身。正例观察到连接从 1 次实际打开到 2 次，原 Run 继续且最终持久化一条完整答复；重新连通时中段未即时补显。仅去掉断开动作的反例不通过。这不是原生实测：在 Dot 运行新 npm 命令明确返回 `unsupported`、无样本；没有原生时延或堆的结论。Linux 原生启动 smoke 的 CI 作业未改变。

定向验证：TypeScript 139 项、Node 的命令/依赖/SSE 与汇总逻辑 78 项、GEPA 162 项、Harness2 11 项通过；Web、sidecar、服务与通用评估 TypeScript 检查也通过。普通 `npm test` 发现 541 个 TypeScript 文件、17 个 Node 测试文件，仍在首个生成校验器检查处停止：未修改 dev 在相同 Node 22.22.2 下与本地切换结果报告同一组 13 个文件，故不把全量入口记为通过，也不在本变更重写无关生成品。项目记忆全量检查同样遇到 dev 已有的旧 Board E2E 引用。回退阶段二时撤销退役及产品实测两个提交，保留阶段一和迁出的产品回归，不触碰任何运行数据。
