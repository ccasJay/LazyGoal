# Goal Board UI 验收工具

基于 Playwright 的轻量级、确定性 UI 调试与视觉回归验收工具。在不侵入前端业务代码的前提下，通过独立的 Fixture HTTP/SSE 模拟服务与 View Registry，实现一键打开指定页面视图、生成确定性截图、采集诊断报告并执行像素级视觉回归测试。视图注册表包含 Architecture（工作区首页）、Session、Trajectory 与 Settings。

## 核心设计与保证

- **契约一致性**：Fixture 响应完全遵循 `@lazygoal/web-contracts` 的 DTO 契约，并在发送前使用对应的 `ContractBinding` 进行只读运行时校验，任何格式漂移均会立即报错。
- **业务代码零侵入**：`apps/goal-board/src` 不依赖、不导入任何 harness 模块；视图定位通过工作区偏好 Cookie 与既有 UI 导航实现。
- **环境隔离**：每次执行均分配独立的 loopback 随机端口与独立 BrowserContext，结束后立即清理，绝不修改、污染真实的 `~/.lazygoal` 目录。
- **确定性截图**：在 1280×900 视口、DPR 1、浅色模式与固定 UTC 时钟下关闭全部 CSS 动画与过渡，等待字体、图片与指标等异步数据加载就绪后输出。
- **有状态 Fixture**：场景可为控制命令提供副作用，并在受理后向同一 Goal 的 SSE 订阅者推送事件；因此可以验证命令受理、提交边界与事件驱动刷新，而不只是首屏快照。

## 常用命令

### 1. 截图与调试 (shot)

```bash
# 截取 Architecture 工作区首页整页视口截图
npm run ui -- shot --view architecture

# 截取指定元素（如首个架构节点）
npm run ui -- shot --view architecture --selector ".architecture-node"

# 截取 Session（问答/审批等待）视图
npm run ui -- shot --view session

# 截取 Trajectory（执行轨迹）视图
npm run ui -- shot --view trajectory

# 截取 Settings（设置）视图
npm run ui -- shot --view settings

# 输出单行 JSON 结果供脚本或 Agent 解析
npm run ui -- shot --view architecture --json
```

### 2. 诊断采集 (inspect)

自动捕获页面运行期间的 Console Error/Warning、JavaScript 未捕获异常、网络失败与 HTTP 状态码异常（≥400）：

```bash
npm run ui -- inspect --view architecture
npm run ui -- inspect --view session --json
```

若存在未被视图声明忽略的错误，命令以非零状态码退出。

### 3. 常驻服务与外部连接 (serve / --attach)

```bash
# 启动常驻 Fixture 服务器供人工浏览器调试
npm run ui -- serve --scenario board-populated

# 连接已启动的真实 LazyGoal Web 服务执行截图与诊断（attach 模式不启动 fixture 服务）
npm run ui -- shot --view architecture --attach "http://127.0.0.1:5173/#my-token"
```

### 4. 声明式交互流程 (flow)

```bash
# 执行内置流程，按步骤输出 PASS/FAIL
npm run ui -- flow --flow send-message

# 输出单行 JSON 报告供脚本或 Agent 解析
npm run ui -- flow --flow send-message --json

# 指定失败截图目录与报告文件
npm run ui -- flow --flow send-message --artifacts /tmp/lg-flow --report /tmp/lg-flow/report.json
```

流程定义在 `ui-harness/src/flows/`，由视图、专用场景和有序步骤组成。步骤支持 `click`、`fill`、`press`、`expect`（可见性、文本、输入值、禁用态、属性、数量）与 `expectControl`（校验 Fixture 实际收到的控制命令）。任一断言失败会立即停止、截取现场并返回失败步骤；运行时诊断与步骤结果相互独立，两者都通过才算通过。

`send-message` 流程演示了完整闭环：场景在命令受理时提交用户消息并进入 `running`，随后依次推送模型开始、正文分块、工具开始与结束，最后提交助手消息并推送终态。因此连续观察能看到 `Waiting for model response`、流式正文（`LazyGoal` / `Streaming`）与工具活动组，而不是一段静止画面；最后的 `Run finished` 仍然只能依赖事件驱动的定向重读。

### 5. 连续观察 (observe)

```bash
# 驱动一个 Goal 工作流，同时按固定间隔录制画面与页面事实
npm run ui -- observe --flow send-message

# 自定义间隔、输出目录与帧数上限
npm run ui -- observe --flow send-message --interval 500 --out /tmp/lg-observe --maxFrames 60 --json
```

页面就绪后先保存初始截图。执行步骤期间串行采样，结束时保留完成或失败截图。每帧先截图，再从 DOM 读取 Run 状态、可见正文和输入栏控件等信息。两次操作之间仍可能发生页面变化，核对短暂状态时以实际图像为准。

LLM 可以先读取 `manifest.json` 的 `keyFrames`，用帧序号在 `frames` 中查找截图路径。`send-message` 索引发送前、运行中、首段临时正文、首次增长、正式答复和终态。未采到的阶段省略。`controlDeltas` 比较发送前与首次运行时的权限、模型和发送／停止按钮，单位为 CSS 像素。`observedGrowthCount` 只统计正式答复出现前，在相邻帧中采到的同一临时正文增长。

`flowOk` 和 `captureOk` 分别表示交互与录制成功，两项均通过时命令退出码为 0。采集错误列在 `captureErrors`，已保存的证据仍可读取。`--maxFrames` 至少为 2，包含初始和最终帧。中间采样因额度被跳过时，报告标记 `limitReached`。

### 6. 浏览器覆盖率 (coverage)

```bash
# 从空输出目录完成 Node 基线、构建、浏览器场景与 LCOV 合并
npm run coverage:goal-board
npm run coverage:goal-board -- --output-root /tmp/goal-board-coverage

# 分步执行（默认输出根为 target/ui-coverage）
npm run coverage:node --prefix apps/goal-board
npm run build:coverage --prefix apps/goal-board
npm run coverage:ui:collect --prefix apps/goal-board
npm run coverage:ui:report --prefix apps/goal-board

# 用两个空输出目录验证完整入口与路径隔离
npm run test:coverage-entry
```

`coverage:goal-board` 由 `ui-harness/src/browser-coverage/coverage.ts` 编排：先跑 Goal Board 的 Node 测试并用 c8 写基线，再用 Vite 生成带 source map 的产物，随后采集全部浏览器场景，最后合并成 `<output-root>/lcov.info`。四个阶段共用同一个输出根目录（默认 `target/ui-coverage`，也可用 `--output-root` 或 `GOAL_BOARD_COVERAGE_ROOT` 指定），每轮先清理本轮产物再重新生成，不会读取上一轮结果。输出根不得包含仓库；仓库内的输出只能位于 `target/` 下。ArchViewer 的 `metrics refresh --scope apps/goal-board` 会创建自己的临时根目录并调用这条入口。

采集在 `launchEnvironment()` 创建页面之后、首次导航之前启动，在 `cleanup()` 关闭页面之前停止。首轮场景为打开会话、切换模型、打开设置、浏览供应商模型、续接已结算 Goal、运行中提交暂停、恢复未启动 Run、展开中断 Run 的副作用确认、保留运行中模型显示与选择推理档位；每个场景单独写入 `<output-root>/browser/raw/<scenario>.json`。

`coverage:ui:report` 用 `v8-to-istanbul` 把每个记录连同对应 JS 与 source map 转成 Istanbul JSON，按场景名顺序合并后交给 `nyc report --reporter=lcovonly`；然后以 `<output-root>/node/lcov.info` 为基线、叠加本轮浏览器数据，写入 `<output-root>/lcov.info`。报告不从自身上一次的输出开始，重复采集不会保留旧分支结果。

Node 测试失败时即使 c8 已写出基线也会在 `node-baseline` 阶段中止，不发布部分覆盖结果。构建、浏览器采集或合并失败同样中止并返回非零退出码；诊断行形如 `coverage_failed stage=browser scenario=<name>: ...`，保留失败阶段与场景名。`metrics refresh --scope apps/goal-board` 因此只在 Node 测试与浏览器场景全部通过后更新快照。

合并规则：

- 行：取基线与浏览器记录的最大命中次数。
- 函数：按 `起始行:名称` 合并；Node 与浏览器对同一源码函数的身份一致。
- 分支：两侧的分支编号不同，同一分支会得到不同标识，逐项合并只会抬高分母；因此基线已有分支记录的文件保留基线模型，只有基线尚无分支的文件采用本轮浏览器记录。

`build:coverage` 关闭压缩。压缩后的单个 bundle 会把 V8 函数区间压到一行，区间起止常落在不同源文件，映射退化为整文件命中。产物写入 `<output-root>/dist/`，不参与正式构建；该位置在图谱 `:root "apps"` 之外，打包代码不会被当成源码计入 CRAP。

`node bin/lazygoal.cjs metrics refresh --scope apps/goal-board` 调用这条入口并把结果写入 CRAP 快照，快照的 `coverage.tool` 标记为 `goal-board`；已有 `packages/<name>` 与 `apps/goal-server` 的 c8 快照保持可读。

### 7. 视觉回归比较 (test:ui-visual)

```bash
# 先执行 harness 自身的隔离、截图、诊断与契约测试
npm run test:ui-harness

# 执行四个桌面视图与仓库基线的像素级比较测试
npm run test:ui-visual

# 显式更新已提交的视觉基线
npm run test:ui-visual:update
```

基线存储于 `apps/goal-board/ui-harness/visual/baselines/`，比较失败产物自动存入 gitignore 的 `visual/artifacts/` 目录。
