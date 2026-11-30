# Desktop 宿主

Tauri 2 桌面宿主，负责窗口、原生能力、项目目录选择、sidecar 生命周期管理与连接信息；业务通信由 Goal Board 直接访问 Node sidecar 的 HTTP/SSE 接口。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 当前能力

Rust 启动 sidecar、完成 stdin/stdout 握手、记录日志、按退避重启，并通过 `backend_connection` 命令交付连接信息；`backend://status` 事件把启动、重启与失败状态推给页面。窗口关闭只隐藏，Cmd+Q 触发优雅关闭。

页面加载 Goal Board 的生产构建产物。未打开项目时显示项目选择页：可选择本地目录打开项目、回到 sidecar 中仍打开的项目，或关闭项目。项目打开后由页面直接与 sidecar 通信；Rust 不转发业务请求。

## 首次配置

当前还没有应用内 Settings 与 Provider 管理，模型配置需要在打开项目前手工完成。未配置或配置无效时打开项目会失败，项目选择页会区分提示缺少配置还是设置文件无效。

1. 创建 Home 目录。默认位置是 `~/.lazygoal`；设置了 `LAZYGOAL_HOME` 时使用该目录：

   ```bash
   mkdir -p ~/.lazygoal
   ```

2. 在 `settings.json` 中声明一个 Provider 连接和默认模型选择：

   ```json
   {
     "providers": {
       "openai-compatible": {
         "primary": {
           "apiKey": "<your-api-key>",
           "baseUrl": "https://api.openai.com/v1",
           "models": [
             { "id": "gpt-4o-mini", "contextWindow": 128000, "maxOutputTokens": 4096 }
           ]
         }
       }
     },
     "selection": {
       "family": "openai-compatible",
       "name": "primary",
       "model": "gpt-4o-mini"
     }
   }
   ```

   `providers` 的第一层键是已注册的 Provider family，`openai-compatible` 指向 OpenAI 兼容的 Chat Completions 端点；第二层是自定义连接名。`selection` 用 `family`、`name` 与 `model` 指向该连接与该连接声明的模型。`apiKey` 与 `contextWindow` 必填，`maxOutputTokens` 省略时不发送该参数，声明时必须小于 `contextWindow`。

3. 限制文件权限（设置了 `LAZYGOAL_HOME` 时换成该目录下的文件）。使用真实凭据时不要把该文件提交到仓库：

   ```bash
   chmod 600 ~/.lazygoal/settings.json
   ```

4. 回到项目选择页点击 `Open directory…` 重新选择同一目录。sidecar 仍在运行时不需要重启应用；若 sidecar 已退出，先启动应用。

   如果提示 `settings.json` 无效，检查 JSON 语法（允许注释与尾随逗号）、`providers` 下的 family 与连接名、`models[].id` 以及 `selection` 是否一致；修正后重新打开同一目录。

5. 打开成功后，点击侧栏 `New goal`，在 `Message LazyGoal…` 输入初始目标并点击 `Start Goal`。如有结构化问题，按界面提示回答；确认会话中出现最终回答并且 Goal 进入完成状态。这一步会调用真实模型，可能产生费用。

Home 中没有 Agent Profile 时使用内置默认 Profile。应用内配置、完整 Settings 与 Provider 管理尚未提供，手工配置是当前入口。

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
