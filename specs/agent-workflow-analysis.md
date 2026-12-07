# Codex 会话工作流沉淀分析

取样：LazyGoal 最近 30 天（2026-11-06 → 2026-12-06）的 52 个 Codex thread，合计 1295 个 turn、9615 条命令、112 次上下文压缩、408 次子代理往返，其中 17 个线程用过子代理。

方法：先把每个 rollout 抽成结构化摘要（用户消息与划词批注、子代理往返、命令序列、工具直方图），再按时间切成 6 批交给并行 subagent 独立分析，最后由主会话交叉去重、逐条核实后才写入本文。本文件只保留能在摘要或原始 rollout 里 grep 到的结论。

## 0. 口径与偏差

52 个 thread 不等于 52 条独立任务线，引用计数前先看这一节。

- t-01 与 t-02：前 8 条用户消息逐字相同，是同一条任务线的两次会话。
- t-13 与 t-14：前 30 条用户消息相同，共享子代理 `desktop_connection_split`。
- t-12 本身是 t-14 派发的 `desktop_wdio_delivery` 子代理线程。
- t-44 与 t-45：用户消息逐条相同，同一任务。
- t-47 与 t-48：`session_meta.forked_from_id` 指向 t-49，是同一任务的分叉。

其中 5 个不在本仓库主路径：t-15（VPS 抢机）、t-21（ssh vps 脚本）、t-34（CPU 占用）、t-35（临时答疑）、t-10（LazySpec 技能重构）。

分支分布：`dev` 23 个、`feat/desktop-backend` 12 个、`refector/project-review` 6 个、`main` 4 个、`feat/goal-board-activity-workbench` 3 个，其余 4 个。

「用户消息」一节里的划词批注形如「选中「…」→ 注释：X」，其中 X 才是意图，选中文本只是上下文。多数返工来自把选中文本当成需求。

## 1. 这 30 天的工作形态

绝大多数线程走同一条骨架：

1. 现象或缺口盘点：贴截图、贴日志、贴「对齐表还差什么」。
2. 方案闸门：用户以批注「设计方案」「讨论方案」「先给我方案」发起，或直接 `/ub-mode`。未得到明确授权前不改码。
3. 落形态：要么走 spec 路线，要么直接小步实现。46 个本仓库线程里，真正走完 `spec.md → 执行 → 验收` 全链路的只有少数，主流是"讨论-改-复验"的小轮次。
4. 分派：需要并行或长时任务时派 subagent，任务书写死"不提交、不动他人改动"，验收权留在主代理。
5. 验证：定向测试 → 类型/契约/文档门 → 真机或浏览器取证。
6. 收尾：中文 conventional commit；证据不足时明确写"未验证"。

有一处结构性失衡值得单独指出：9615 条命令里重复最多的是排障而不是构建——起停服务、清端口、解 `database is locked`、补 `node_modules`、换凭证、修夹具路径。这些每次都要重新发明，属于最该固化的部分。

## 2. 建议新增的项目级 skill

六个批次共产出 23 条提案，去重合并后收敛为 7 个新 skill 加 1 项改为扩展现有 skill。优先级按"证据广度 × 返工代价"排。

| 优先级 | skill | 支撑 thread | 覆盖的返工面 |
|---|---|---|---|
| P0 | `lg-agent-delivery` | 10 个 | 派发无契约、交付不可信 |
| P0 | 扩展 `lg-ui-develop`（不新建） | 15 个 | 窗口取证缺操作细节 |
| P0 | `lg-regression-evidence` | 4 个 | 全量回归判读靠猜 |
| P1 | `lg-complexity-metrics` | 6 个 | CRAP/变异口径误读 |
| P1 | `lg-state-risk-review` | 6 个 | 隐式状态机由用户发现 |
| P1 | `lg-skill-audit` | 3 个 | skill 引用的命令已消失 |
| P2 | `lg-local-web-runbook` | 5 个 | 起停与本地环境排障 |
| P2 | `lg-increment-round` | 4 个 | 非 spec 轮次无闸门无收尾 |

### P0-1 `lg-agent-delivery`

合并了三处重复提案（原 S1-1「派发与交接」、S2-1「子代理交付」、S3-3/S6-3「交付复核」）。它同时覆盖"我派出去"和"别人交回来"两个方向。

- 触发：用户说"派发/指派 subagent""你只负责验收"，或收到子代理、外部 agent 的完成报告，或要确认"这件事到底做没做"。
- 步骤：
  1. 任务书五要素：范围（含"不改他人未提交改动"）、每项先写一条能复现缺口的失败测试、命令级验收集、**不推送**、回报格式（分支 + SHA + 命令 + 结果 + 未验证项）。
  2. 显式指定模型来源，别让子代理自己找凭证。
  3. 主线程不轮询，等通知；其间可接新任务。
  4. 交付核验固定命令集：`git -C .worktrees/<name> status --short --branch`、`git rev-list --left-right --count dev...<branch>`、`git log --oneline <base>..HEAD`、`git show --oneline --stat <sha>`，再抽一条测试复跑。
  5. 三类偏差必须点名：只调查未实现（分支仍停在基线）、重复劳动（同一检查跑多次）、声称通过但案例失败。
  6. 复核子代理新增的测试是否**在修复前会失败**——t-48 用"修复前隔离基线 1/5 通过"证明测试有效，t-47 则查出断言缺少检查点。
- 证据：t-05「当前源码已冻结，可以开始重建并进行真实 Desktop 视觉验收。我没有提交」；t-14「子代理完成了技术调查，**迁移还没实现**」；t-11「每项先写一条能复现缺口的测试，再用 WebdriverIO 验收用户操作」。
- 为什么现有不够：`lg-spec-worktree-execution` 只覆盖"单 spec 在自己的 worktree 里执行"，不覆盖"父线程如何验收另一个 agent"，仓库 35 个 skill 无一涉及回报真伪。

### P0-2 扩展 `lg-ui-develop`：窗口取证补六项（原提案 `lg-visual-evidence`，不新建）

原方案设想 Desktop / Web / 草稿三档入口，其中 Web 档在本仓库已不成立：主树三个 `package.json` 都没有 Playwright 依赖，没有 `playwright.config.*`，没有 `e2e/`，也没有 MCP 配置，`apps/goal-board/ui-harness/` 是空目录；`npm run ui -- serve/shot/inspect`、`check:ui-harness`、`test:ui-visual` 全部不存在（`grep -rl playwright --include=package.json .` 只命中 `.worktrees/` 下的陈旧副本）。唯一可用的观测入口是 `npm --prefix apps/desktop run test:ui-harness`。

`lg-ui-develop` 现有 42 行已经写了动态观测纪律：触发前采集初态、为采集设时间或帧数上限、用关键帧或相对时间说明变化、未捕获阶段列为未验证、失败从首个偏离步骤定位。所以缺的不是纪律，而是操作细节与判据。

- 触发：用户贴截图说"看着不对"，或要求"动态验证 / 视觉检查 / 先给原型"，或改动涉及流式正文、Thinking、加载态、动画、遮挡；草稿仍走 `apps/goal-board/ui-drafts/`（已被 `.gitignore:33` 忽略）。
- 关键检查项：
  1. 每轮新建语义命名的取证目录，从基线目录克隆 `run.sh`/`visual.spec.mjs`/`observe-wire.cjs` 并改 `art=`；**旧目录一律不覆盖**，否则偶发无法回溯。
  2. Desktop 判读顺序固定：`wdio.log`（首个偏离步骤）→ `upstream.jsonl`（上游事件与 offset）→ `frames.json`（帧序、字符长度、transient 与已提交消息）→ 关键帧 PNG。
  3. 归因门槛：结论必须带时间戳与字符数，例「首个正文增量后 151ms」；无法判定的写"未捕获"，不得升级成"已修复"。
  4. 报告指纹：每份 `report.json` 已记录 `headSha`、`workingTreeDirty`、`exitCode`。实测 64 份报告全部是脏树，其中 23 份通过、干净树通过 0 份——"在未提交改动上验收"是常态，所以规则只能是"宣称某个提交通过时，必须在该提交上复跑或明确标注基于未提交改动"，不能简单判定脏树无效。另跑两轮排除 flaky。
  5. 失败先证夹具再证产品：`/var` → `/private/var` 的路径规范化差异、隐藏 WebView 不执行绘制帧，都曾被误判为产品缺陷。
  6. 交互兜底要标注性质：鼠标点击不稳改走 Enter 属于稳定性修补，不算产品修复。
  7. 一次性脚本的结论必须固化成 `ui-harness/test/*` 用例，否则视为未验证。
  8. 命令一律从当前 `package.json` 读取，不硬编码（根 `package.json` 现在只有 `contracts:generate` 和 `build:web`，历史上的 `npm run ui`、`check:ui-harness`、`test:ui-visual` 都已移除）。
- 证据：t-01 一轮内 6 次宣称"已修复并冻结"，用户仍在 msg 11/12 复现并写「旧失败记录已被覆盖，所以目前不能确认其根因」；t-06「采集的 258 个界面状态中，没有出现 Thinking 条目」；t-27 用临时脚本把 224px 量到 0px 后才固化。
- 为什么不新建技能：AGENTS.md 的技能路由已经把"Desktop UI development, WebdriverIO acceptance, and window observation"归给 `lg-ui-develop`，新建会让同一职责出现两个入口。本批又有四个批次各自提了一个 UI 验收技能（S1-1、S4-1、S5-2、S2-4），合并后落在同一个文件里最省。

### P0-3 `lg-regression-evidence`

- 触发：要跑根 `npm test`（`node scripts/run-regression.mjs`），或要给出"全量回归通过"的结论。
- 步骤：
  1. 先读 `scripts/run-regression.mjs` 的真实标记，不凭记忆写判据。
  2. 启动即重定向：`npm test > /tmp/lazygoal-<feature>-regression.log 2>&1`。
  3. 轮询用 `rg -n '^not ok|^\[regression\]|^# (tests|fail|pass)' <log> | tail -24`，判活进程用 `ps -Ao pid,etime,command | rg 'run-regression'`，不要连续裸 `tail` 猜进度。
  4. 登记已知良性噪声：`benchmarks/test/prompt-evaluation/reflection-bridge-adversarial.test.ts` 的 429/500 是注入用例，会长时间退避重试，不是挂起也不是环境问题。
  5. 结论必须含：退出码、抽取的计数、日志路径、跑的是哪个提交、哪些段被跳过及原因。
  6. 提交后源码或测试再变，重跑受影响段，不复用旧通过。
- 证据：t-48、t-47、t-49 三条线都在重复同一套日志考古，每条线要做 2-4 次"是挂了还是在退避"的判断。
- 为什么现有不够：`lg-pre-push-checks` 只规定"该跑什么"，不规定怎么跑、怎么读、哪些行是噪声、结论要哪些字段。

### P1-4 `lg-complexity-metrics`

- 触发：问"还能再降复杂度吗""下一步优化什么"，或涉及 `.metrics/`（`crap.edn`、`dry.edn`、`mutate/`）、`scripts/refresh-uml-crap.py`。
- 步骤：只用 `.metrics/crap.edn` 的数字选点 → 先甄别"高 CRAP 是真复杂还是采集缺失"（0% 覆盖率会让 CRAP 虚高）→ 建行为基线 → 一次一个可独立验证的切口 → 定向测试 → 同一采集场景复算 → 报告"前 → 后"两个数字。变异测试作兜底门槛。
- 检查项：`0.0` 覆盖率不等于未测试；采集范围要排除 `.worktrees`，否则 crapper 会把 worktree 当目标跑 `npm test`；主组件降分但总入口未降、或拆出的新文件分值接近原值，都算未完成（t-33 的"复杂度只是换了位置"）。
- 证据：t-27 的 55,048 是采集缺失造成的假高；t-25 收尾报「217 CC → 158 CC、mutation 18/18」。
- 为什么现有不够：`lg-find-simplifications` 是结构审计，不含度量采集与复测；35 个 skill 零处提及 crap/mutation/.metrics。

### P1-5 `lg-state-risk-review`

合并 S4-3「状态风险审查」与 S5-4「spec 批准前清单」。同一份清单，两个检查时点。

- 触发：设计或审查任何跨进程、跨组件的交互状态（ask_user 提交与结算、模式预约、审批回执、刷新重连）；用户出现"隐式状态机""竞态""解耦"这类词；spec 即将批准。
- 批准前逐条打勾：
  1. 隐式状态机：同一实体遇到提交/作废/重连/缓存淘汰时，哪条事实优先，由谁裁决，是否只允许状态所有者发作废信号。
  2. 删除清单：本次要删掉的旧模式、旧字段、旧配置分支是否全部列出（漏写会被当场退回）。
  3. 残留顺序：通知先到、数据延迟、迟到帧三种时序是否都有验收用例。
  4. 部分失败：失败时哪些状态已经提交。
  5. 范围守门：角色层（Supervisor/Worker）与基础设施层是否被混进同一份 spec。
- 实现侧规则：禁止用"Run ID 是否变化""loading 计数""响应到达顺序"推断语义结论；迟到响应只作用于原请求；回执丢失、回读失败、存储成功但未路由三种故障都要有可区分的 pending 状态与恢复路径。
- 证据：t-32「检查隐式状态机风险」、t-36「设计spec，注意不要有隐式状态机」、t-37/t-40/t-44 三次都由用户主动索要才会被检查。
- 为什么现有不够：`lg-domain-development` 只有一句"领域规则由状态所有者裁决"，没有风险清单和验收句式。

### P1-6 `lg-skill-audit`

- 触发：要检查项目级 skill 是否过期，架构迁移或产品线退役之后，或给 skill 加了新入口需要同步时。
- 步骤：声明权威源（`package.json` scripts、各 app 的 `README.md`、`apps/goal-server/notes/desktop-api.md`、`AGENTS.md`、CLI `--help`）→ 三类漂移逐条核（命令是否还存在、路径是否还存在、验收流程是否已被替代）→ 可疑项实测而非读文档 → 产出"优先级 + 证据行号 + 建议动作"表 → 改后批量校验（`quick_validate.py`、`npm run check:docs`、`git diff --check`）→ 有安装副本时用 `git show HEAD:<file> | diff -u - ~/.agents/skills/<file>` 证明一致。
- 证据：t-14 审计了 18 个开发 skill，两项需更新；t-10 用 `diff -u` 发现仓库副本与 `~/.agents/skills` 安装副本漂移。
- 为什么现有不够：`lg-doc-standards` 管文档格式，不管"skill 里引用的命令/路径是否仍存在"。

### P2-7 `lg-local-web-runbook`

- 触发：启动、停止、重启 LazyGoal Web；遇到 `database is locked`、`Missing required environment variable(s)`、`ERR_MODULE_NOT_FOUND`；改完 UI 页面没变化。
- 步骤：实例清单三件套（`ps` 过滤 `bin/lazygoal.cjs`、`lsof -nP -iTCP -sTCP:LISTEN`、`curl …/healthz`）→ 退出分档（交互实例 `kill -INT`，测试残留按进程组 `pkill -TERM -g`，禁止无差别 `kill -9`）→ 环境三查（`LLM_*` 是否覆盖 profile、`LAZYGOAL_HOME` 是否与其他实例共享、锁文件依赖是否装好）→ 隔离启动（临时 Home + 临时工作区）→ 报告端口、healthz、模型目录里是否出现目标字段。
- 证据：t-38、t-41、t-42、t-43、t-45 五个线程反复踩同一批坑；t-41 里"旧实例没退导致新 UI 没生效"就是典型误判。
- 为什么现有不够：`lg-pre-push-checks` 只管推送门禁，`lg-ui-develop` 只管已就绪窗口，没有一条讲"把服务跑起来并排障"。

### P2-8 `lg-increment-round`

- 触发：用户声明本轮不走 LazySpec（"本session不使用lazyspec"）、直接给一段改动意图、或说"下一步/继续"。
- 步骤：闸门（未收到"帮我实现"之前只读不改，方案每条挂 file:line）→ 实施单元表（每单元一行"操作 → 预期行为"，一次只落一个）→ 红测试先行（`node --import tsx --test --test-name-pattern='<用例名>' <test file>`，先跑出失败并留证）→ 收口检查（`npm run build:web`、`npm run check:docs && git diff --check`）→ 收尾四段（改动 / 验证数字 / 未闭环项 / 下一轮一条建议带锚点）→ 范围锁（把未授权项写进"本轮不做"）。
- 证据：t-19、t-23、t-25、t-27，`ub-mode` 分别被引用 10/13/12/15 次；t-23 标题即"本session不使用lazyspec"；t-25「完成了，下一步呢」、t-27「下一步继续优化什么呢」。
- 为什么现有不够：35 个 skill 全是领域任务型，没有一条定义"非 spec 轮次"的批准闸门与收尾信息量；`using-lazyspec`/`writing-spec` 会强行引入 `spec.md`，与本批实际流程相反。

## 3. 应当修订的既有 skill

| skill | 现状问题 | 要补什么 | 证据 |
|---|---|---|---|
| `executing-plan` / `lg-spec-worktree-execution` | 把隔离 worktree 写成强制前提，与用户"不用新建 worktree、在这个分支继续"直接冲突 | 模式门三选一（worktree / 当前分支原地 / 子代理叠加）；补子代理委派协议与父级复核门 | t-47、t-48、t-49、t-51 |
| `lg-contracts` | 「变更传播」只管文档与 TSDoc，不管删除类变更的连带物 | 撤销清扫清单：删 `src/generated/<x>` → `contracts:generate -- --write` → `--check` → **旧夹具专项 rg**（含 `apps/desktop/ui-harness/test/*.spec.mjs` 选择器）→ notes → `tsc --noEmit`。另加 provider 能力取证一节（只写实测通过的档位，探测结果落 JSONL，走系统代理时用 `node --use-env-proxy`） | t-02、t-07、t-09；t-38、t-40、t-45 |
| `lg-domain-development` | 只讲怎么定术语与所有权，不讲"何时可以开始改码" | 方案闸门：未获方向确认前不改码；每个未确认决策单独成段并带确认标记，使"是否逐个确认"可被 grep；方案须含更小改动备选与影响面 | t-09 用户直接质问"为什么你没有按照skill中规定的逐个讨论问题" |
| `lg-pre-push-checks` | 是按变更面选证据的矩阵，没有跨层的"谁跑、跑几次"约定 | 三层验证矩阵：任务检查（每任务最小集）/ 功能验收（spec 完成时一次）/ 合入检查（最终候选只跑一次）。显式写出重复来源：`executing-plan` 的全量要求 + `lg-feature-integration` 的合并前再跑 + spec 里的 `npm test` 已包含 `check:docs`/`check:dependencies`。附派发固定句 | t-10、t-14 |

## 4. 高频返工模式

按出现频次排序，每条都能在摘要里复核。

| # | 模式 | 代价 | 预防落点 |
|---|---|---|---|
| 1 | 证据越界：定向测试通过 → 宣称"已修复并冻结" → 用户复测仍复现 | t-01 一轮内 6 次 | `lg-ui-develop` 取证六项的归因门槛 |
| 2 | 每 TODO 全量回归，三层规则叠加 | 整轮时间 | `lg-pre-push-checks` 三层矩阵 |
| 3 | 子代理报"完成"其实只做了调查 | 分支停在基线，白等一轮 | `lg-agent-delivery` 核验命令集 |
| 4 | 旧夹具/旧选择器拖住契约变更 | 回归长期红 | `lg-contracts` 旧夹具专项 rg |
| 5 | 夹具问题误判成产品缺陷（`/var` 规范化、隐藏 WebView 不绘帧、凭证过期静默跳跑） | 两轮返工 | `lg-ui-develop` 取证六项的先证夹具 |
| 6 | 覆盖上一轮失败产物，偶发无法比对 | 根因永久丢失 | 每轮新目录、禁止覆盖 |
| 7 | 隐式状态机由用户发现而非自查 | 3 次 | `lg-state-risk-review` |
| 8 | skill 写了不存在的命令 | 每次都要现场排 | `lg-skill-audit` |
| 9 | 一次抛出多个未解释问句，用户无法拍板 | 反复要求"解释一下" | 提问三段式：场景 → 选项 → 后果，一次一个决策 |

## 5. 已核实的事实性腐化（建议先修）

这几条是本轮亲自核过的，与"建议新增 skill"不同，它们是现有仓库状态的问题。

1. `.execution-progress.md` 被 Git 跟踪，而 `.gitignore:30` 只忽略了 `specs/**/.execution-progress.md`。复核：`git ls-files | grep '^\.execution-progress\.md$'` 有输出；`git show HEAD:.execution-progress.md` 打印的是上一份 spec 的旧进度，` M .execution-progress.md` 会反复污染提交。修法二选一：`git rm --cached .execution-progress.md` 并把规则改成 `.execution-progress.md` 全局忽略，或把进度文件移到 `specs/<feature>/` 下。
2. skill 里引用的命令已消失。根 `package.json` 现在只有 `contracts:generate` 和 `build:web`；`npm run ui`、`check:ui-harness`、`test:ui-harness`、`test:ui-visual` 均不存在。仍然存在的是 `apps/desktop` 的 `test:ui-harness`、`apps/goal-board` 的 `build:ui-harness`、`apps/goal-server` 的 `build:sidecar`。复核：`jq -r '.scripts|keys' package.json`。
3. `lg-playwright-observe` 不是意外丢失，而是在 `70291ff6 docs(skills): 将界面开发与验收切换到桌面端` 中被主动删除：同一次提交还把 `lg-ui-develop` 砍掉 87 行、`lg-spec-worktree-execution` 砍掉 50 行。主树里 Playwright 的依赖、配置、e2e 目录、MCP 配置均已不存在，只有 4 个陈旧 worktree 保留副本。若确实要恢复 Web 端观测能力，前提是先把 Playwright 重新引入，而不是先写 skill。
4. 仓库副本与 `~/.agents/skills` 安装副本双份存在，已出现漂移（t-10 用 `git show HEAD:<file> | diff -u -` 发现）。需要明确哪个是权威源。
5. 统计口径混杂：catalog 库（`~/.codex/sqlite/codex.db`）含 ChatGPT 云端与远程 SSH 会话且只扫到本地 423/658，适合展示、不适合计数；权威计数用 `~/.codex/state_5.sqlite` 的 `threads` 表。

## 6. 不建议固化的

- side conversation 通道用法（t-03）、粘贴报告请审（t-16）、mermaid 画 harness 链路（t-07）：都是单例，样本不足。
- VPS 抢机与 sing-box 运维（t-15、t-21）：不在本仓库职责内。
- `ui-drafts` 原型批注环（t-14）：`lg-ui-develop` 已覆盖，只需在其中补一条"草稿必须用现有 CSS 变量"。

## 7. 复核方法

摘要与分批判证留在 `/tmp/lg-codex-analysis/`（临时目录，重启后可能不在）。重建方式：

```bash
sqlite3 -json ~/.codex/state_5.sqlite "
select id, title, cwd, created_at, rollout_path from threads
where created_at >= strftime('%s','now','-30 days') order by created_at desc;"
```

对某个 thread 回原始证据：

```bash
p=$(sqlite3 ~/.codex/state_5.sqlite "select rollout_path from threads where id='<thread-id>';")
[ -f "$p" ] && cat "$p" || zstd -dc "$p.zst" | grep -F '<要核对的原文>'
```

本文所有引文的 thread 编号对应第 0 节的口径；`t-NN` 是摘要文件名前缀，映射见摘要目录的 `INDEX.md`。
