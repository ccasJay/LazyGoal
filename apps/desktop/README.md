# Desktop 宿主

Tauri 管理单实例窗口、原生目录选择、sidecar 生命周期和本机认证。见[模块概览](notes/overview.md)、[语义表](notes/semantics.md)和[首次使用](../../README.md#第一个-goal)。

## 开发

在仓库根目录按[安装说明](../../README.md#在-apple-silicon-mac-上启动)准备依赖。执行 `npm run desktop` 构建并启动应用。

## UI 验收（WebdriverIO）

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
