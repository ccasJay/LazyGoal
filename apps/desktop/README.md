# Desktop 宿主

Tauri 2 桌面宿主，负责窗口、原生能力、项目目录选择、sidecar 生命周期管理与连接信息；业务通信由 Goal Board 直接访问 Node sidecar 的 HTTP/SSE 接口。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 当前能力

Rust 启动 sidecar、完成 stdin/stdout 握手、记录日志、按退避重启，并通过 `backend_connection` 命令交付连接信息；`backend://status` 事件把启动、重启与失败状态推给页面。窗口关闭只隐藏，Cmd+Q 触发优雅关闭。

页面加载 Goal Board 的生产构建产物。未打开项目时显示项目选择页：可选择本地目录打开项目、回到 sidecar 中仍打开的项目，或关闭项目。项目打开后由页面直接与 sidecar 通信；Rust 不转发业务请求。

## 首次配置

1. 在项目选择页打开 `Settings`，从 AI 分区设置一个 Provider。可从预设开始，也可通过 `Add Provider` 配置自定义连接。填写凭据并浏览或手动添加模型，然后保存。
2. 在 Models 分区选择 `Default model`，再点击 `Done`。桌面端将配置写入 LazyGoal Home 的 `settings.json`，默认 Home 为 `~/.lazygoal`。
3. 点击 `Open directory…` 打开项目，再点 `New goal` 发送第一条消息。Goal 会使用已保存的默认模型。

如果设置文件无效，按 Settings 中的诊断修正文件，再重新打开项目。模型配置与端点细节见 [配置模块说明](../../packages/config/notes/overview.md#设置文件)。

## 开发

运行前先安装依赖并生成两份产物（在仓库根目录）：

```bash
npm install
npm --prefix apps/goal-server run build:sidecar
npm run build:web
```

再启动桌面端（本目录）：

```bash
npm run tauri -- dev
```

Rust 单元测试覆盖协议解析、重启退避、令牌格式与序列化字段：

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

## 打包

打包顺序固定：先构建前端与 sidecar，再准备 Node 与随包 `rg`，最后由 Tauri 签名并生成 `.app`。命令在仓库根目录执行：

```bash
npm run build:web
npm --prefix apps/goal-server run build:sidecar
npm --prefix apps/desktop run prepare-package
npm --prefix apps/desktop run tauri -- build --bundles app
npm --prefix apps/desktop run verify-package
```

- `prepare-package` 从 nodejs.org 下载 Node 22.22.2（darwin arm64），按官方 SHA-256 校验归档，复制为 `src-tauri/binaries/lazygoal-node-aarch64-apple-darwin` 供 `bundle.externalBin` 使用，并对 sidecar 的 `bin/rg` 做 ad-hoc 签名。Node 与应用的签名在 Tauri 打包时完成。
- `bundle.resources` 把 `apps/goal-server/build/sidecar` 复制到 `Contents/Resources/sidecar`；`externalBin` 落到 `Contents/MacOS/lazygoal-node`。Tauri 用 `src-tauri/entitlements/desktop.plist` 中的 `com.apple.security.cs.allow-jit` 签名应用与 Node；资源目录里的 `rg` 不会被 Tauri 重签，因此提前签名。
- `verify-package` 检查 bundle 布局、`codesign --verify --deep --strict`、Node 的 entitlement 与 JIT 执行、`rg` 签名，再以 `--packaged-app` 模式运行 sidecar 冒烟：READY、鉴权、打开项目、脚本化 Goal、关闭与无残留 Worker。

产物位于 `src-tauri/target/release/bundle/macos/LazyGoal Desktop.app`。

## 目录

- `src-tauri/src/main.rs`：应用装配、dialog 插件、单实例、窗口与退出语义、`backend_connection` 命令。
- `src-tauri/src/sidecar.rs`：sidecar 监管、协议解析、重启退避、日志与路径解析。
- `src-tauri/capabilities/default.json`：主窗口的命令与目录选择权限。
- `src-tauri/entitlements/desktop.plist`：Node 运行时与应用共用的 JIT entitlement。
- `src-tauri/tauri.conf.json`：加载 Goal Board 构建产物，声明页面源、CSP、`externalBin` 与资源布局。
- `scripts/fetch-node.mjs`：下载、校验并交付打包用的 Node 运行时。
- `scripts/prepare-package.mjs`：准备打包输入并签名随包 `rg`。
- `scripts/verify-package.mjs`：对生成的 `.app` 做签名与行为验收。
- `src-tauri/binaries/`：下载的 Node 运行时；被 git 忽略。

## 限制

- 仅打包 macOS arm64；Intel 与 universal 产物不在本轮。
- 当前只做 ad-hoc 签名，没有 Developer ID 与公证；分发前需要替换签名身份并重新验证 JIT entitlement。
- sidecar 的架构指标刷新依赖 `c8`，打包环境没有该命令，刷新入口返回 503。
- 项目列表保存在 sidecar 进程内，sidecar 重启或应用退出后需要重新选择项目。
- 关窗不终止应用的行为尚未自动化验证。
