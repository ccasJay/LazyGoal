# Desktop 宿主

Tauri 管理单实例窗口、原生目录选择、sidecar 生命周期和本机认证。见[模块概览](notes/overview.md)、[语义表](notes/semantics.md)和[首次使用](../../README.md#第一个-goal)。

## 开发

在仓库根目录按[安装说明](../../README.md#在-apple-silicon-mac-上启动)准备依赖。执行 `npm run desktop` 构建并启动应用。

## UI 验收（WebdriverIO）

### WDIO Session

WDIO Session 让多条命令作用于同一测试窗口。外部 Agent 根据上一步的画面决定接下来做什么，不必为探索一个菜单先写测试脚本。

原生交互需要带图形桌面的 macOS arm64、Rust 和 Xcode Command Line Tools；先用 `npm run check:install` 检查各安装目录，按诊断补齐依赖。`open` 默认重建测试应用；只有产物版本戳与当前 HEAD 一致、构建和当前工作树都干净时，才可用 `open --no-build`。正式应用和 Linux 启动预览不接入此会话。

```bash
npm --prefix apps/desktop run ui:session -- open
npm --prefix apps/desktop run ui:session -- observe
```

打开单帧截图，结合这一屏列出的控件决定下一步。比如要打开设置，只有当**当前**结果把设置入口标为 `e3` 时才用下面的编号；否则换成这一屏的实际引用。

```bash
npm --prefix apps/desktop run ui:session -- click e3
```

每次单独点击、输入或按键后，结果都有一张新 PNG 和更新的控件树；先看结果再选下一步。异步状态还在变化时用 `observe` 重新看；只需找最新控件引用可用 `snapshot`，不产生截图。完整操作和参数见 `npm --prefix apps/desktop run ui:session -- --help`。

核对整个窗口的宽窄布局时，可用 `npm --prefix apps/desktop run ui:session -- resize 820 680`。宽、高是窗口外框的逻辑像素，各为 1–4096 的整数。操作仍在同一测试窗口，返回新截图和控件树；清单分开记录请求尺寸、窗口实测外框、WebView 视口的 CSS 像素及 DPR，以及 PNG 的像素尺寸。读回外框允许原生换算产生的 1px 误差。系统限制尺寸、驱动不支持或几何读回未稳定时，命令失败并保留能取得的实测数据和截图；先查看证据，不要盲目重试。调整尺寸是单独操作，不放在 `capture` 后。

给多行输入框填字时，将整段文本作为一个参数传给 `fill <当前文本框引用> "text"`。测试窗口按字面保留换行和 Tab，只更新草稿，不发送。需要时再点发送按钮或单独用 `press` 检查键盘行为。单次 `fill` 上限仍为 4000 字符；请勿填入个人凭据。这个动作不调用系统剪贴板，不能代替 macOS 上真实的 Cmd+V 验收。

核对静态布局，一张当前截图即可。要看过渡，让采样覆盖一次动作。例如，若当前要验证的按钮引用是 `e8`，用下面这条命令代替单独点击；不要先点击，再重复点击录制：

```bash
npm --prefix apps/desktop run ui:session -- capture --frames 5 --interval-ms 250 -- click e8
```

命令返回本次截图与 `manifest.json` 的路径。清单记录实际采集时刻及动作时间；带动作时首帧在触发前、末帧在动作命令完成后，中间各帧不保证捕获每次重绘。默认 5 帧、间隔 250 ms；可选 2–20 帧、100–2000 ms，请求跨度不超过 10 秒，实际耗时可能更长。

#### 会话证据索引

会话目录的 `timeline.jsonl` 按已受理命令追加：`observe`、单个动作、`capture`、`resize`。仅取控件树的 `snapshot`、开关会话与窗口准备不记步；并发被拒绝的命令也不占序号。索引不保存输入值或按键内容，截图、控件树及上游 WDIO 诊断仍可能显示测试内容，只使用合成数据。

按 `seq` 分组，`at` 是记录时间，`command`、`action` 标识命令和适用的控件引用，`manifest` 从会话目录相对定位，不复制帧与窗口读数。同一序号有以下记录：

- `begin` 预留清单路径；有动作时此时尚未发送（`not-issued`）。
- `issuing` 在调用驱动前落盘，表示动作可能已发送（`unknown`），不证明驱动已收到。
- `end` 在完整写出最终清单后追加。`actionStatus` 区分无动作（`none`）、未送出（`not-issued`）、驱动确认（`ok`）、已知拒绝或实测不符（`rejected`）和结果未确认（`unknown`）；不判断业务目标是否达成。`evidenceStatus` 独立记录 `complete`、`partial` 或 `failed`。动作未知时也可能有完整截图；动作确认后采集仍可能失败。

中断后，没有 `end` 就查看最后一条记录和现存清单；初始 `incomplete` 清单若尚未更换，不确认动作结果或列出所有落盘文件。若最后一行写到一半，保留并读取之前的完整行，另开会话后再操作。超时、掉线和写盘中断都不会自动重放；请先观察，再判断动作是否需要重试。

#### 启动与关闭

会话使用独立的测试包和临时 Home。用 `npm --prefix apps/desktop run ui:session -- close` 结束当前会话。

### 固定回归

执行 `npm --prefix apps/desktop run test:ui-harness` 验证登记连接、创建两个环境、保存与切换草稿和退出。测试产物在 `ui-harness/.artifacts/`。如已核实构建对应本次改动，可用 `test:ui-harness:reuse` 复用。独立测试包使用原生目录选择替身，不接触日常 Home。

### Linux 启动预览（WebdriverIO）

通过 `npm --prefix apps/desktop run test:ui-harness:linux -- <deb-绝对路径>` 运行解包后的应用。需要 Linux、X11、tauri-driver 和 WebKitWebDriver。

## 打包

### macOS arm64

在仓库根目录依次运行以下命令。

```bash
npm run build:web
npm --prefix apps/goal-server run build:sidecar
npm --prefix apps/desktop run prepare-package
npm --prefix apps/desktop run tauri -- build --bundles app -- --locked
npm --prefix apps/desktop run verify-package
```

默认产物在 `apps/desktop/src-tauri/target/release/bundle/macos/LazyGoal Desktop.app`。本机签名不等于 Apple 公证。验收检查架构、签名、Node JIT、Codex、SQLite 线程、随包许可与旧入口缺席。然后在隔离 Home 中使用本机脚本端点执行原生编辑、暂停、退出、恢复、返工和复验。

### Linux amd64 启动预览

使用相同的前三步构建，再运行 `npm --prefix apps/desktop run tauri -- build --bundles deb -- --locked`。通过 `scripts/verify-linux-deb.sh` 核对资产、认证与执行拒绝。Linux 不提供 macOS 的执行隔离能力。
