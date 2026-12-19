# Desktop 宿主

Tauri 2 桌面宿主，负责窗口、原生能力、项目目录选择、sidecar 生命周期管理与连接信息；业务通信由 Goal Board 直接访问 Node sidecar 的 HTTP/SSE 接口。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 当前能力

Rust 启动 sidecar、完成 stdin/stdout 握手、记录日志、按退避重启，并通过 `backend_connection` 命令交付连接信息；`backend://status` 事件把启动、重启与失败状态推给页面。macOS 关闭窗口只隐藏，Cmd+Q 退出；Linux 关闭最后一个窗口即退出。两种退出路径均关闭 sidecar。

页面加载 Goal Board 的生产构建产物。未打开项目时显示项目选择页：可选择本地目录打开项目、回到 sidecar 中仍打开的项目，或关闭项目。项目打开后由页面直接与 sidecar 通信；Rust 不转发业务请求。

## 首次配置

1. 从首次启动页选择一个供应商预设；或进入 `Settings → AI` 使用受支持的 ChatGPT 登录或自定义端点。已有可用连接可以直接选文件夹。凭据与模型配置位于本机 LazyGoal Home（默认 `~/.lazygoal`）。
2. 首次添加预设时，输入凭据，等待目录发现成功，点 `Save and choose folder…`。要先建项目也可直接点 `Open project folder…`。目录名用作项目名，首个目录自动成为主目录；创建空项目和设置多个目录的入口仍在。
3. 选择文件夹后直接进入草稿，尚未发送。检查输入框旁显示的模型，必要时手选，输入任务并明确发送；遇到执行位置或审批提示时手动确认。

如果设置文件无效，按 Settings 中的诊断修正文件，再重新打开项目。模型配置与端点细节见 [配置模块说明](../../packages/config/notes/overview.md#设置文件)。

## 从单目录项目升级

旧版 `projects.json` 使用版本 1 时，退出 LazyGoal 和访问同一 Home 的后台实例。在仓库根目录预览并迁移：

```bash
node --import tsx scripts/migrate-desktop-projects.ts
node --import tsx scripts/migrate-desktop-projects.ts --apply
```

迁移沿用当前 `LAZYGOAL_HOME`，保留旧登记表备份与原工作区文件。每个旧项目的目录会成为新项目的主目录，能用当前协议读取且已结束的 Goal 历史会复制到新项目。旧快照、待执行记录和授权仍留在原工作区。

## 开发

首次运行前在仓库根目录安装依赖。

```bash
(
  set -e
  npm ci
  for lockfile in apps/*/package-lock.json packages/*/package-lock.json; do
    npm ci --prefix "${lockfile%/package-lock.json}"
  done
)
```

在仓库根目录构建并打开桌面端。该命令依次重新构建界面与 sidecar、准备随包 Node 与 `rg`、生成 release `.app`，最后打开该应用。

```bash
npm run desktop
```

产物位于 `src-tauri/target/release/bundle/macos/LazyGoal Desktop.app`。修改界面或 sidecar 后，先退出正在运行的应用，再重新运行该命令即可加载新构建。需要安装到其他位置或做分发验收时，按[打包](#打包)执行。

Rust 单元测试覆盖协议解析、重启退避、令牌格式与序列化字段：

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

## UI 验收（WebdriverIO）

要让 Agent 按当前画面选择下一步，用[交互会话](#wdio-session)；要把同一组断言重复跑一遍，用[固定回归](#固定回归)。以下命令从仓库根目录运行。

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

`open` 默认从没有 Provider、登记项目或 Goal 的临时 Home 启动，便于验收首次配置。只看已有界面时，可任选一个场景跳过手工准备：

```bash
npm --prefix apps/desktop run ui:session -- open --scenario project-ready
npm --prefix apps/desktop run ui:session -- open --scenario goal-ready
npm --prefix apps/desktop run ui:session -- open --scenario mistral-deepseek
```

- `project-ready` 打开临时项目，在空白新建 Goal 输入框中选好离线模型，不创建 Goal。发送 `Harness project B goal` 可体验预置回复。
- `goal-ready` 自动发送一次上述提示，等回复、已结束的 Run 和真实指标栏可见后返回。现有离线夹具不提供实际 token 用量，也不会将未匹配的提示转给外部模型。
- `mistral-deepseek` 打开隔离测试项目，并从本机 `~/.lazygoal/settings.json` 中唯一匹配的 Mistral 连接复制 `deepseek-v4-1-flash-1017` 及其凭据到临时 Home；模型请求会发送到 Mistral 并可能产生费用。只输入合成数据；截图、控件树、日志和模型请求可能包含 Goal 内容。关闭会话时删除临时 Home。此模式的 Node fetch 仅允许本地 HTTP 和 Mistral HTTPS，不是限制工具进程的网络沙箱。

每次只打开一个会话；下一次 `open` 要先 `close`。场景可和 `--no-build` 一起使用，产物仍须与干净的当前 HEAD 匹配。本次场景写入会话及截图清单，准备失败会报告步骤并保留可取得的证据。若要手工检验首次连接，使用默认 `open`，在 **Settings → AI** 添加 OpenAI compatible 连接，端点 `http://127.0.0.1:9/v1`、占位密钥 `harness-key`、模型 `harness-model`。不要在界面中输入个人凭据。

完成或失败都要关闭会话，再跑固定回归。关闭后临时 Home 与项目被清除，截图、`snapshot.txt`、清单和 `timeline.jsonl` 保留在 `apps/desktop/ui-harness/.artifacts/sessions/<id>/`。

```bash
npm --prefix apps/desktop run ui:session -- close
```

### 固定回归

生成中断线的定时采样是[单独的产品实测](../../benchmarks/board-sse-reconnect/README.md)，不随固定回归运行。

`npm --prefix apps/desktop run test:ui-harness` 在真实 macOS 测试 `.app` 中验收窗口流程。入口依次构建 Goal Board 的 `ui-harness` 前端、sidecar、打包输入与测试应用，然后串行运行两条 WebdriverIO 用例：

1. 在项目选择页新建项目并登记主目录，确认设置关闭恢复草稿焦点，从侧栏项目名返回概览，最后退出并确认 `.app`、sidecar 与 WebDriver 端口全部释放。
2. 从没有设置文件的 Home 启动，配置 Provider，在首次发送前为各 Goal 选择工作模型，再在两个项目间创建与切换 Goal。流程覆盖项目指标刷新（含 Goal Board 范围与后端快照核对）及失败后保留旧快照、`/spec` 草案校验、问答等待时换模、下一轮消息队列，以及运行中的 Steer 与 `blocked` 恢复。

两个入口共用同一批用例，构建与否由调用者选择：

- `npm --prefix apps/desktop run test:ui-harness` 先完成四步构建再运行，用于源码改动后的验收。构建成功时写入 `src-tauri/target/ui-harness/.harness-build.json`，记录产物对应的提交与工作区脏标记。
- `npm --prefix apps/desktop run test:ui-harness:reuse` 跳过构建，直接启动已有测试应用。入口依据该版本戳报告产物与当前源码的差异；不一致或工作区脏时只告警，是否接受陈旧产物由调用者判断。产物缺失时明确失败并指向构建入口。

测试应用启用 `ui-harness` Cargo feature，标识为 `dev.lazygoal.desktop.uiharness`，产物在 `src-tauri/target/ui-harness/`，与正式包隔离。目录选择器由仅测试构建注册的命令替代；模型响应来自 `ui-harness/support/scripted-stream.cjs`，经 `NODE_OPTIONS` 注入 sidecar 与 Worker。每轮在临时目录生成独立 `LAZYGOAL_HOME` 与两个项目，截图、sidecar 日志与 WDIO 日志写入 `ui-harness/.artifacts/<timestamp>/`；失败时保留临时工作区并返回非零状态。

固定回归以用户能找到的入口定位控件，例如在 **Projects** 中点项目名进入同一项目概览，不沿用旧界面层级。调整入口或其可访问名称时，在同一次变更检查并更新相关验收场景。

终端显示首个失败步骤和证据路径，`report.json` 记录实际运行、耗时与跳过原因。每条用例的完整 WDIO 日志保存在 `wdio/picker/` 或 `wdio/flow/`；若采集到失败截图，它也在对应目录中。前一条失败而未执行的流程不会算成通过。

文件产物用例从桌面窗口点击 **Open file** 和 **Reveal in Finder**，断言接口响应以及文件操作的绝对路径和参数。测试 sidecar 将 `/usr/bin/open` 调用记录到该轮的 `native-open.jsonl`，避免启动编辑器和 Finder 窗口。

需要 macOS arm64、Rust、Xcode Command Line Tools 与仓库根目录的依赖安装。WebdriverIO 依赖声明 Node 22.23.4 以上，而当前打包版本是 22.22.2；入口以现有版本运行并产生引擎警告，命令仍可完成。正式构建不启用 `ui-harness` feature、测试插件、内联能力或测试命令；发布前仍以 `verify-package` 为准。

### 手动试用离线模型回复

在仓库根目录运行 `node scripts/offline-model.mjs`。终端打印本次的 `http://127.0.0.1:<port>/v1`；保持运行，按 Ctrl+C 关闭。这个开发端点不随应用启动，也不需要模型账号。

在已配置好开发环境的 macOS 上，从另一个终端在仓库根目录启动**独立测试实例**，不要打开日常使用的项目：

```bash
demo="$(mktemp -d)"
mkdir "$demo/home" "$demo/project"
printf 'Test project: %s\n' "$demo/project"
LAZYGOAL_HOME="$demo/home" npm run desktop
```

1. 在 **Settings → AI → Add Provider → Custom provider → OpenAI compatible** 中新建连接，填入上一步打印的端点，API key 只填 `offline-only`。添加 `offline-reply` 和 `offline-error` 两个模型，测试容量填上下文 `128000`、最大输出 `4096`。
2. 打开空的测试项目，以 `offline-reply` 发送一条合成 Goal，观察三段正文逐步出现并最终只提交一条回复。换成 `offline-error` 可查看模型调用失败；它总是返回 HTTP 400，而不生成答复。

回复与输入无关；端点只接受本机请求，不转发或记录提示、不调用工具、不支持结构化输出。Linux 发行预览仍不能执行 Goal。无需窗口时，可用 `node --import tsx --test apps/goal-server/test/offline-model.integration.test.ts` 在临时目录验证实际模型适配器和无界面 Runtime。

### Linux 启动预览（WebdriverIO）

Linux 验收直接启动从 amd64 `.deb` 解包出的生产应用，用外部 `tauri-driver` 和 `WebKitWebDriver` 读取原生 WebView。它不启用 `ui-harness` feature、不加载测试 IPC，也不用 Chrome 替代原生窗口；现有 macOS harness 不变。

在配有 Xvfb、xauth、DBus、Openbox、wmctrl 和 `webkit2gtk-driver` 的 Linux 上，使用 Node.js 24.22.1 以上的 24.x 版本：

```bash
cargo install tauri-driver --version 2.2.0 --locked
npm --prefix apps/desktop run test:ui-harness:linux -- /absolute/path/lazygoal.deb
```

测试在独立的 X11 会话和临时 Home 中运行，核对启动预览、最大化与还原时的 WebView 变化，以及关窗后原生宿主、sidecar 和回环端口退出。项目、Provider 与 Goal 均保持禁用；不连接模型服务。截图和诊断留在 `ui-harness/.artifacts/linux-preview.*`，公开仓库的 CI 不上传这些文件。无可用虚拟显示的环境不能完成此测试。

## 打包

桌面图标维护在 [SVG 源文件](./src-tauri/icons/lazygoal.svg)。修改后，在仓库根目录重新生成并更新打包引用的两个资源：

```bash
icon_output="$(mktemp -d)"
npm --prefix apps/desktop run tauri -- icon "$PWD/apps/desktop/src-tauri/icons/lazygoal.svg" --output "$icon_output"
cp "$icon_output/32x32.png" "$icon_output/icon.icns" apps/desktop/src-tauri/icons/
```

### macOS arm64

打包顺序固定：先构建前端与 sidecar，再准备 Node 与随包 `rg`，最后由 Tauri 签名并生成 `.app`。命令在仓库根目录执行：

```bash
npm run build:web
npm --prefix apps/goal-server run build:sidecar
npm --prefix apps/desktop run prepare-package
npm --prefix apps/desktop run tauri -- build --bundles app
npm --prefix apps/desktop run verify-package
```

- `prepare-package` 从 nodejs.org 下载 Node 22.22.2（darwin arm64），按官方 SHA-256 校验归档，复制为 `src-tauri/binaries/lazygoal-node-aarch64-apple-darwin` 供 `bundle.externalBin` 使用，并对 sidecar 的 `bin/rg` 和 `bin/goal-file-metadata` 做 ad-hoc 签名。Node 与应用的签名在 Tauri 打包时完成。
- `bundle.resources` 把 `apps/goal-server/build/sidecar` 复制到 `Contents/Resources/sidecar`；`externalBin` 落到 `Contents/MacOS/lazygoal-node`。Tauri 用 `src-tauri/entitlements/desktop.plist` 中的 `com.apple.security.cs.allow-jit` 签名应用与 Node；资源目录里的二进制不会被 Tauri 重签，因此提前签名。
- `verify-package` 检查 bundle 布局、`codesign --verify --deep --strict`、Node 的 entitlement 与 JIT 执行、`rg` 签名，再以 `--packaged-app` 模式运行 sidecar 冒烟：READY、鉴权、打开项目、脚本化 Goal、关闭与无残留 Worker。

产物位于 `src-tauri/target/release/bundle/macos/LazyGoal Desktop.app`。

### Linux amd64 启动预览

Linux 产物用于验收 Tauri 窗口、随包 Node/rg 和 sidecar 生命周期，不是功能完整的桌面版。窗口在后端 READY 后显示预览说明。该平台的 sidecar 只提供带 Bearer 鉴权的就绪检查，不加载项目、Provider、Goal 或 Worker；不读取现有 LazyGoal 数据，不提供绕过开关。

使用 Ubuntu 22.04 amd64 和 [Tauri Linux 构建依赖](https://v2.tauri.app/start/prerequisites/)，包括 Rust 1.96.0、Node 22.22.2、WebKitGTK 4.1 开发库。原生冒烟另需 `binutils`、`xvfb`、`xauth`、`dbus-x11`、`openbox` 和 `wmctrl`。在仓库根目录执行：

```bash
npm run build:web
npm --prefix apps/goal-server run build:sidecar
npm --prefix apps/desktop run prepare-package
npm --prefix apps/desktop run tauri -- build --bundles deb -- --locked
bash apps/desktop/scripts/verify-linux-deb.sh apps/desktop/src-tauri/target/release/bundle/deb/*.deb
```

验证脚本解包，不安装；检查 Debian 元数据、amd64 ELF、glibc 基线与运行时资源，验证 sidecar 拒绝项目和执行请求，并在 Xvfb 中启动解包后的原生窗口，确认关窗后 sidecar 退出。CI 构建并验收 `.deb`，同时生成 `SHA256SUMS`。仅在私有仓库上传 Actions 产物；公开仓库只运行验收，不提供下载，不创建 GitHub Release。Linux 日志为 `${XDG_DATA_HOME:-~/.local/share}/dev.lazygoal.desktop/logs/sidecar.log`。

## 目录

- `src-tauri/src/main.rs`：应用装配、dialog 插件、单实例、窗口与退出语义、`backend_connection` 命令。
- `src-tauri/src/sidecar.rs`：sidecar 监管、协议解析、重启退避、日志与路径解析。
- `src-tauri/capabilities/default.json`：主窗口的命令与目录选择权限。
- `src-tauri/entitlements/desktop.plist`：Node 运行时与应用共用的 JIT entitlement。
- `src-tauri/tauri.conf.json`：加载 Goal Board 构建产物，声明页面源、CSP、`externalBin` 与资源布局。
- `src-tauri/tauri.ui-harness.conf.json`：UI harness 构建的应用标识与前端产物覆盖。
- `ui-harness/`：WebdriverIO 配置、用例、脚本化模型与运行入口；产物写入 `.artifacts/`。
- `scripts/fetch-node.mjs`：下载、校验并交付打包用的 Node 运行时。
- `scripts/prepare-package.mjs`：准备打包输入并签名随包 `rg`。
- `scripts/verify-package.mjs`、`scripts/verify-linux-deb.sh`：分别验收 macOS 应用或 Linux 预览包。
- `src-tauri/binaries/`：下载的 Node 运行时；被 git 忽略。

## 限制

- 完整桌面仅支持 macOS arm64；Linux 只构建 amd64 启动预览。未声明 Linux 发行版安装矩阵、其他架构或分发格式。
- 当前只做 ad-hoc 签名，没有 Developer ID 与公证；分发前需要替换签名身份并重新验证 JIT entitlement。
- 架构指标采集使用当前项目的测试与开发依赖。依赖要求见 [Desktop 模块说明](./notes/overview.md#边界与限制)。
- 项目列表保存在 sidecar 进程内，sidecar 重启或应用退出后需要重新选择项目。
- 关窗不终止应用的行为尚未自动化验证。
- UI harness 只覆盖 macOS arm64；当前自动断言用户可见的流式状态与最终已提交正文，不单独断言瞬时正文预览。
