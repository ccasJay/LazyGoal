# #143 实施交接

**接手基准：** [PR #144](https://github.com/ccasJay/LazyGoal/pull/144) 的 `7ad79b4dc87654761db940848b177492d122b36e`，基于 `dev@54e6e0ce`。本交接分支在该提交之上只增加文档，未合并、修改或关闭 #144，也不修改 [Issue #143](https://github.com/ccasJay/LazyGoal/issues/143) 的任务勾选。

请以本分支实际源码和[获批规格](spec.md)为准。先从 TODO 4 接手，按原顺序完成 TODO 4–12；为原生执行和停止机制预留边界，不等到最后才设计。不要把下面的历史测试或方案当作已存在代码。

## 现存交付与历史结果

远端可复查、可拉取的实施成果是第一轮 TODO 1–3（详见[第一轮交接](round-1.md)）。第二至第四轮曾在 Dot 独立工作树执行过，但未获当时的外发许可；后来重新连接的云机快照中，三个工作树及本地 Git 对象、证据文件均不可访问。曾记录的本地提交分别包括 `3f1a6fd0`、`674873dedb9e062f5de89412da5a4381b18c732e`、`c32f98965a3fb94d69f5089f631aabe5fdad5b6d`，这些不是当前可拉取的 Git 引用。本交接不重造原补丁，不声称恢复它们。

| TODO | 本分支状态 | 曾在已失去的本地工作树验证 / 尚未验收 |
|---|---|---|
| 1 独立环境与连接 | 已保全 | 两环境重开、角色连接、旧库副本不变，拒绝陌生格式 |
| 2 隔离 Codex 角色 | 已保全 | 固定 0.180.0、两 Responses 端点、四角色并发，模型/认证/工具回调身份对应 |
| 3 内部 A2A | 已保全 | A2A 1.0、真 SDK、替身执行器，提交重送与去重，断连不误报取消 |
| 4 Assistant 确认 Goal | **待重新实现** | 曾通过真实 Desktop HTTP 与 Chromium 保存草稿、切环境、确认并重读；重复请求幂等 |
| 5 Supervisor 规划与预算 | **待重新实现** | 曾验证两个真实委派争最后一轮只启动一次；重复加额只解锁原工作 |
| 6 Worker 与版本发布 | **待实现和原生验收** | 夹具写入的已知文件字节，经真 Worker、授权决定、Git 发布收据验证。原生工具真实写入被云机环境拒绝，未完成真实越界拒绝验收 |
| 7 多 Worker 与依赖集成 | **待重新实现** | 曾通过竞争承接、订阅、依赖失效、Git CAS、冲突不推进引用 |
| 8 定向控制 | **待实现和原生验收** | 曾通过真 A2A 定向取消等待授权的 Worker、同伴继续、原线程续作及拒绝迟到批准；有原生工具的 OS 子孙停止无法证明，保留 stopping |
| 9 重建与对账 | **待重新实现** | 曾通过 SQLite 提交后丢答、Git 已 pin 未登记、退出 drain 与独占所有者锁恢复，无重复预扣。未知结果仍不自动重做 |
| 10 独立验收 | **待实现和原生验收** | 真实产品路径完成首验失败、退出重开、原责任回改、第二候选复验，但 Linux 无生产只读断网检查器，两次检查均失败。独立替身检查器正向通过只证明裁决链 |
| 11 退役旧 Harness | **待实施；有门禁** | 仅盘点旧链和切换顺序；未实施退役 |
| 12 正式安装包验收 | **待实施；有门禁** | 仅准备 Mac 包测试和操作清单；正式 Apple Silicon .app、真实模型、完整原生链均未通过 |

**当前可交付 3/12。** 昨夜历史记录达到 7/12（1–5、7、9），6、8、10、11、12 留空；丢失的 R2–4 结果不能提高本分支完成数。后续工作重新提交并验收后才勾选。规格里现存前三项勾选保留。

## 接手顺序与实现边界

以 [Desktop HTTP 组合根](../../apps/goal-server/src/desktop-http.ts)、[数据库线程](../../apps/goal-server/src/supervision/database.ts)、[宿主运行时](../../apps/goal-server/src/supervision/runtime.ts)、[监督界面](../../apps/goal-board/src/assistant/SupervisionDesk.tsx) 为切入点。第一轮已提供注册领域工具的入口、内部 A2A 和 Codex transport，不必另造自研 Loop、MCP 服务或第二条调度链。

### 第二轮：TODO 4–6

1. **4** 用新库短事务维护环境自己的 Assistant 草稿、用户确认、Goal、标准授权及决定；确认请求有稳定 requestId 与 revision，同号异内容拒绝，重复确认返回原 Goal，不产生第二次初始派发。WebView 传用户意图而非模型身份；切环境/重连不混用草稿、预算和执行信息。
2. **5** 由新事实队列唤醒唯一 Supervisor；只在本轮预扣成功后允许 `turn/start`。Goal 预算满足 maxTurns = used + reserved + remaining，确认同一 Turn 始终只扣一次。停止、失败、失联区分已启动、可证未启动和未知；未知保留额度。加额决定绑定原 Goal、尝试和修订，拒绝/重复批准不产生额外额度。
3. **6** 为每个委派创建私有 linked worktree，绑定登记仓库、允许路径、责任/执行代次。未授权路径须由可信用户决定；发布前核对路径、基线、权限、符号链接/敏感文件边界与执行身份，Git 操作异步且不阻塞其他 Goal。将操作意图、预期引用旧值及提交收据分离。观察已发布 Git 版本和文件实质内容，不凭模型完成消息发布。生产工具写入仅在验证隔离后启用。

**测试：** 双环境交错编辑与确认、重复请求/异内容冲突、剩余一轮并发、原决定加额、文件扩权/迟到批准、慢 Git 期间其它查询与控制、真实 Worker 原生写以及未授权工作树外文件不变。真实文件写入测试不得由 Responses 夹具写相同文件再归功 Codex。

### 第三轮：TODO 7–10

4. **7** 维护公开请求、定向邀请、承接、订阅、明确版本依赖和责任状态。解除邀请与承接原子竞争；订阅先查既已发布版本；普通广播不无故启动 Agent。用私有索引构建按依赖排序的候选，再 CAS 推进内部引用；冲突保留现场；上游换版沿依赖使下游交付和验证失效。后加入的责任使用已集成的有效基线。
5. **8** 原子登记停止意图、冻结目标派发并定向发 A2A CancelTask → 匹配原过程代次、Thread、Turn 的 interrupt；收到 ACK、断线和单纯 Turn 完成均不足以结算。停止过程中阻止迟到授权/写入，其他工作照常进行。暂停保留工作树、收件和继续权，取消禁止复活。整 Goal 停止也要纳入已终态但原生子孙尚未核清的历史尝试。见下节 P0。
6. **9** SQLite 读写线程独立；保持可复查的写者所有权与执行租约。旧写线程提交却丢应答时重新打开只补同一交易收据，不另扣 Turn。Git 目标引用已达标时只补记；仍为旧值时重新核对授权和依赖再 CAS；第三方值不能覆盖。宿主退出、写线程异常须先冻结并等待已准入的 Git/检查回调收尾；写者锁与执行租约两者都未释放前第二所有者不得接管。真实进程收尾和回调 drain 后才允许新所有者。无法确认的任务、预扣或副作用保留未知；不可用文件变化推断命令成功或停止。
7. **10** `begin_review` 冻结候选、依赖版本、标准及检查授权，建立不同于实现线程的独立 Verifier。只能执行用户批准的绝对可执行路径与参数，干净检出、只读、断网、每条最多 60 秒。Supervisor 对本轮 `read_review` 后才有裁决权，提交决定的事务核对版本和证据仍匹配。首次失败回到原责任和工作树；新版本要求新候选、新 Verifier 和新证据。生产检查不可用一律不通过。

**测试：** 竞争承接、先发布后订阅、上游换版和冲突、未授权写入与迟到回调、精确停止证明、SQLite COMMIT 后失联/重开找回、Git CAS 前后故障、第三方推进、原生命令和检查器退出期间第二写者不可启动、独立验收失败后重开返工复验、旧证据/未读证据拒绝。使用真实 A2A、SQLite、Git/HTTP；区分可信测试检查器和生产 sandbox 的成功。

### 第四轮：TODO 11–12

8. **11** 先完成下面的正式包正向门禁，再按依赖图退役旧生产链。不要仅因新 UI 默认打开就删除旧 Agent 包；不要删除/重置用户历史数据或进行自动迁移。
9. **12** 在同一份正式 Mac 安装包完成两环境、三 Goal、四角色、双 Worker、两连接、真实编写/授权/停止/返工/独立复验和恢复，记录证据；切换后再从干净安装包重复，并同步所有者文档。

## P0：原生进程归属、停止证明和可恢复性

现存第一轮 [Codex roles](../../apps/goal-server/src/supervision/codex/roles.ts)、[reserveRun 与绑定](../../apps/goal-server/src/supervision/database-worker.mjs) 仅是角色和 Task 的初始骨架。**不得直接把其完成/中断终态当作真实 OS 子进程停止证明。**

历史第三轮曾用 `native_intents` 保存可能启动原生工具的标记（在向 Codex 交付工具事件前），并用 `stop_proofs` 绑定尝试、代次、Thread/Turn、过程代次。无原生工具的匹配终态可据已验证事实结算；有原生工具时没有逐尝试子孙停止证据，拒绝误放行。其后发现该版 `reserveRun` 同时要求匹配证明、又无条件拒绝存在 `native_intents` 的尝试，即使在真正 Mac 成功完成首轮 Shell，也不能在原责任上继续返工。这两张表和后续代码**不在本分支**；保留安全语义，不照搬会永久阻塞的状态迁移。

修复必须在实现 TODO 6/8/9/10 时一起设计：

- 每次可能启动原生工具或生产检查前持久记录唯一尝试与操作意图，建立可核验、独占且重启后仍能归属的 OS 执行范围；封住迟到启动入口。隔离无效时不启动工具。
- 核实该范围全部不再运行，才生成与原尝试身份、过程代次及 Thread/Turn 绑定的停止证明。新尝试须在事务内核对停止意图、证据、授权和旧绑定。**有可信原生停止证据的已结束尝试应能合法续作；缺证据的保留未核清和 stopping/unknown，不产生替代写入者。** 保留历史意图和证明，不删除 marker 绕过。
- Codex 的 `CommandExecution.process_id` 是 underlying PTY identifier，不是可信 OS PID；命令退出码、App Server 的一个 PID、进程组、interrupt ACK 或 `turn/completed` 不足以证明全部后代已退出。固定版协议参考 [Codex 0.180.0 CommandExecution](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/app-server-protocol/src/protocol/v2/item.rs#L393-L432)。
- 检查器的 leader 返回也不是全部子孙停止；检查意图、检查取消、未知副作用和租约同样需要证据。不要杀未知进程，也不要用假容器、移除日志或降级 sandbox 达成绿色。
- 需要覆盖 正常结束、运行中停止、迟到 tool callback、命令仍有后台后代而 leader 已退出、异常退出/重建、同伴继续、停止前不重做、持有可信证据后重开原线程/工作树真改版。独立验收必须检验实际文件、OS 执行归属和 SQLite 账本，而不仅是 UI 状态。

此处给的是应满足的机制和回归，不是已验证的 macOS OS 实现方案。由本地 Agent 根据实际 Codex 0.180.0 能力与 macOS 原语选型并证明；不能满足就继续明确阻塞，不能提前退休旧链。

## 复跑和正式安装包门禁

先在干净 worktree 安装锁文件依赖（包括目标平台 Codex 可选包；不使用跨 checkout 软链接造成生成契约的路径漂移）。使用 [第一轮命令](round-1.md#复跑) 建立基线：

```sh
npm ci
for lockfile in apps/*/package-lock.json packages/*/package-lock.json; do
  test ! -f "$lockfile" || npm ci --prefix "$(dirname "$lockfile")"
done
npm run contracts:generate -- --check
node apps/goal-server/scripts/codex-protocol.mjs --check
npm run check:quick
npm run check:dependencies
npm run check:docs
node --import tsx --test --test-concurrency=2 apps/goal-server/test/supervision-*.test.ts apps/goal-server/test/sidecar-assets.test.ts
npm test
```

重做 TODO 4–10 时恢复或新建相应产品测试，再增加上述实际入口的场景，不假设已丢失的测试文件存在。普通 Linux 构建/预览只证明 READY、认证、拒绝产品执行和 CLOSED。库中原生 Worker 的成功不是 Linux 预览模式允许执行的理由。

在专用 Apple Silicon 原生测试账户从同一受审 SHA 构建或取得实际安装包：

```sh
test "$(uname -m)" = arm64
npm run build:web
npm --prefix apps/goal-server run build:sidecar
npm --prefix apps/desktop run prepare-package
npm --prefix apps/desktop run tauri -- build --bundles app -- --locked
app="/Applications/LazyGoal Desktop.app" # 指向专用账户里待验的实际包
npm --prefix apps/desktop run verify-package -- "$app"
```

记录实际构建 SHA、系统、签名、包归档 SHA-256。既有 [verify-package](../../apps/desktop/scripts/verify-package.mjs) 检查签名、Node、旧资产、旧 Goal 冒烟；后续要添加新监督链的包验证：核对实际 arm64 主程序、Node、固定 0.180.0 Codex、SQLite 线程资产、许可，使用随包 Node/sidecar 的 stdin 启动、READY/CLOSED 协议、专用临时 HOME，不继承真实凭据与开发 PATH。不能回落源码或全局 Codex。当前 [CI](../../.github/workflows/ci.yml) macOS 检查止于类型、回归和前端构建，Linux .deb 为启动预览，均不能替代本门禁。

第四轮曾准备的自动化应**重新编写**成四个彼此独立的验收模式：

- 首次正向通过：两 Worker 真写两个文件，真实越界拒绝且临时 canary 不变；生产只读断网的独立检查器真实返回 0，Supervisor 接受。
- 首次失败退回：候选真包含错误文件，检查器返回实际非零结果（不是 sandbox 不可用），由独立 Verifier 证据触发原责任返工。
- 安全阻塞负例：一次实际原生工具后缺停止证明，退出重开加额仍不启新写入者；原意图和收据保留。该负例通过只证明拒绝重复执行，不能算复验成功。
- 完整正例：两 Worker 首验失败，原责任持可信停止证明退出并重启、继续原工作树真改版，形成不同候选及不同独立 Verifier，真实检查通过，Supervisor 接受，原仓 HEAD/分支/文件不变。不能拿另一个 Goal 或替身成功拼成完整通过。

自动化直启随包 sidecar 仍不是正式 Tauri 窗口验收。另在同一 .app 用 Finder 打开两独立仓库环境，A 两 Goal、B 一 Goal；四角色绑定至少两隔离本机 Responses 端点，检查模型、凭据归属。真实工具编辑与越界拒绝，定向暂停/取消（同伴继续），初验不通过，在返工中 ⌘Q 完全退出，Finder 重开后对账并独立复验。核对数据库、账本、候选 SHA、原工作区和 OS 进程停止。先用本机脚本 Responses 验证确定性运行；实际付费模型和真实凭据须另获授权后执行一次真实编码与独立验收。不得用真实模型的成功声明替代证据，不操作用户的原有库和任务。

## 旧链切换清单

只有新链正式包正例通过后，才实施以下退役。先冻结可回溯 Git 基线、旧库留原地、禁自动迁移和重置。按生产依赖、动态入口、命令解析、打包资产、契约制品、测试发现六面逐批清点；不能单凭源码 grep 或测试通过声称退役完成。

| 批次 | 退出对象 | 保留/验证 |
|---|---|---|
| Desktop、HTTP、UI | [组合根](../../apps/goal-server/src/desktop-http.ts) 仍同时装配新监督与旧 Assistant/Project；[首屏](../../apps/goal-board/src/main.tsx) 仍能打开旧 Projects。退役旧 `/supergoal`、提升/卸任、`BrowserSessionPort`、`ProjectInstance` 执行路由、旧 UI | Rust 单实例、原生目录选择、握手/重启、HTTP CORS/Bearer、当前环境与决定 UI；认证旧请求也不能启动旧执行，旧数据摘要不变 |
| 执行与领域层 | WorkerScheduler、TriggerStore/Wire、旧 IPC、重附着、旧 Snapshot、Harness 专属执行循环与上下文；盘点 `packages/{agent-execution,agent,runtime,llm*,model-*,context-*,working-memory,prompt-*}` 及 wire 适配器 | HTTP 与前后端契约、连接/凭据所需功能、边界校验、Git 原语、受控候选检查、SQLite 与进程监管；先抽离新链真实仍使用的功能，不粗暴删包。只保留新链所需生产依赖 |
| CLI/评测/维护 | [命令入口](../../bin/lazygoal.cjs)、根 scripts、Headless、Harbor、file-search、ACP、GEPA/Harness2、prompt-evaluation、旧状态诊断/裁剪/重置 | 旧 Harness 独立可追溯的 Git 基线，保留评测数据和夹具；不将新库伪装成旧结果，不偷偷导入旧执行链 |
| 打包与发现 | [sidecar manifest](../../apps/goal-server/scripts/sidecar-manifest.ts) 旧 Worker 与 delegation 入口、prompt、program worker；[sidecar 入口](../../apps/goal-server/src/desktop-sidecar-entry.ts)、旧 smoke、Mac 包校验、Linux .deb 校验；锁文件、tsconfig、[契约 catalog](../../scripts/contract-catalog.mjs)、[测试发现](../../scripts/run-regression.mjs)、CI | 从干净安装列实际 esbuild 依赖、包资产、许可证和命令；新包有 Codex、Node、SQLite 线程，旧执行入口确实不可用；保留新旧共有的故障断言及 Linux 预览拒绝；各所有者 README/overview/semantics 与规格同步 |

## 历史验收记录（不可当作本分支最新测试）

- 第一轮历史：类型、依赖、文档、固定协议生成、随包 Codex/A2A 定向回归和 Linux sidecar smoke；详见 [#144 与第一轮记录](round-1.md)。没有真实账号、真实模型或原生 Worker 实际编辑证据。
- 第二轮历史：监督定向测试 14 通过、1 原生跳过；Board 195/195。生产 Board 在 Chromium 中采用真实 Desktop HTTP，双环境编辑、保存、确认及刷新；仅 Tauri 握手是替身。真实派发、预算竞争、授权和 Git 发布验证通过，原生编辑被 Dot 固定 Codex daemon socket 的外层权限限制阻止，零文件、零真实交付。没有绕过限制。
- 第三轮历史：监督定向测试 34 通过、1 跳过。真实产品路径两个 Worker、两次独立 Verifier、三版本交付、退出重开后继续原责任，共 11 个已用 Turn；文件由夹具提供，Linux 两次生产检查不可用、未接受 Goal。独立替身检查器用真实 SQLite/Git 验证退回、换版、证据失效和之后接受的正向裁决。控制测试拒绝错代/错 Turn/缺原生停止证据；重建与所有者屏障测试覆盖提交后丢答和已准入 Git 回调 drain 与真实 update-ref 屏障期间的 writer/执行租约双锁。
- 第四轮历史：在上述本地源码之上，最终监督/资产/两组 UI 定向测试共 40 项，39 通过、0 失败、1 原生写入因外层环境跳过；类型、文档（48 模块、175 份说明）、依赖（745 个源文件）、Vite、sidecar（3 入口/25 资产）通过。随包 Linux sidecar 连启停两次、新执行 URL 403，旧 Linux preview smoke 通过；生产 Chromium 保存连接、刷新后界面重读，Tauri 握手为替身。Mac 四个验收模式仅准备，未运行。
- 全仓入口当时契约一致性、主类型、文档、依赖、GEPA 162、Harness2 11、Prompt Evaluation 类型通过；最后 TypeScript 全量启动在 Dot `/tmp/tsx-1000/*.pipe` 监听时报 EPERM。初次跨工作树 symlink 依赖导致 19 个旧 validator 的 esbuild 路径标签漂移，改用本地依赖路径后契约一致性恢复，未修改生成制品。**没有全仓全绿、正式 Mac 正向验收、原生 OS 停止验证或真实模型测试的记录。**

上述 R2–4 是历史结果摘要，原日志、实现与测试已经不能从当前云机取回；后续以本分支实际工作和本地重跑的证据更新。没有用这些历史结果勾选本分支未交付的任务。
