# Desktop 宿主

Tauri 2 桌面宿主，负责窗口、原生能力、项目目录选择、sidecar 生命周期管理与连接信息；业务通信由 Goal Board 直接访问 Node sidecar 的 HTTP/SSE 接口。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 当前能力

Rust 启动 sidecar、完成 stdin/stdout 握手、记录日志、按退避重启，并通过 `backend_connection` 命令交付连接信息；`backend://status` 事件把启动、重启与失败状态推给页面。窗口关闭只隐藏，Cmd+Q 触发优雅关闭。

页面加载 Goal Board 的生产构建产物。未打开项目时显示项目选择页：可选择本地目录打开项目、回到 sidecar 中仍打开的项目，或关闭项目。项目打开后由页面直接与 sidecar 通信；Rust 不转发业务请求。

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

## 目录

- `src-tauri/src/main.rs`：应用装配、dialog 插件、单实例、窗口与退出语义、`backend_connection` 命令。
- `src-tauri/src/sidecar.rs`：sidecar 监管、协议解析、重启退避、日志与路径解析。
- `src-tauri/capabilities/default.json`：主窗口的命令与目录选择权限。
- `src-tauri/tauri.conf.json`：加载 Goal Board 构建产物，声明页面源与 CSP。

## 限制

- 仅支持 macOS，尚未打包、签名或公证；release 形态的 `Resources/sidecar` 与 `lazygoal-node` 在打包切片配置。
- 项目列表保存在 sidecar 进程内，sidecar 重启或应用退出后需要重新选择项目。
- 关窗不终止应用的行为尚未自动化验证。
