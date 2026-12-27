# Desktop 宿主

## 数据流

单实例 Tauri 通过 stdin 交付一次性令牌。sidecar 在回环地址监听后报告 READY，窗口通过 backend_connection 取得地址、令牌与 hostEpoch。业务请求直接访问[监督服务](../../goal-server/notes/desktop-api.md)。窗口切换环境不停止正在执行的工作。Linux 只提供预览。

## 生命周期

状态机为 `starting → ready → restarting → failed`。启动握手超时 20 秒、优雅关闭超时 10 秒，超时后强制结束进程。非预期终止后按 1/2/4/8/16 秒退避重启，最多 5 次；超过后进入 `failed`，不再自动重启。每次启动都生成新的令牌与 `hostEpoch`，重启后旧连接信息立即失效。主动退出不重启。

macOS 关闭窗口只隐藏窗口，应用与 sidecar 继续运行；再次点击 Dock 图标恢复窗口。Linux 关最后一个窗口即退出。Cmd+Q 与系统退出走同一关闭路径：先写 `{"kind":"shutdown"}` 并关闭 stdin，等待 sidecar 写出 CLOSED 并退出；超时才 kill。系统的 `terminate:` 只发出 `RunEvent::Exit`，应用内主动退出先发 `RunEvent::ExitRequested`，两者都触发同一份幂等关闭。

单实例插件保证第二次启动只聚焦已有窗口，不会产生第二个 sidecar。

## 日志

stderr 与生命周期事件追加写入 `sidecar.log`，macOS 使用 `~/Library/Logs/LazyGoal`，Linux 使用 Tauri 的应用日志目录。文件达到 10MB 时在下次启动把现有文件轮转为 `sidecar.log.1`。令牌不写入日志；stdout 只按协议前缀解析。

## 路径与运行形态

- 开发（debug）：Node 取 PATH 中的 `node`，入口指向仓库内 `apps/goal-server/build/sidecar/desktop-sidecar.mjs`。缺产物时应用启动失败，并提示先运行 `npm --prefix apps/goal-server run build:sidecar`。
- 打包（release）：Node 取应用可执行文件同级的 `lazygoal-node`，入口指向 `Resources/sidecar/desktop-sidecar.mjs`；两者缺一即启动失败。
- 前端：`build.frontendDist` 指向 `apps/goal-board/dist`；开发与打包都加载同一份静态产物，不启动前端开发服务器。

macOS 每次启动 sidecar 时读取系统静态 HTTP(S) 代理。随包 Node使用同一代理环境，OAuth 换令牌、模型目录和 Responses 请求都遵从该环境。本机回环端口始终直达。代理转发失败时由调用方收到网络错误。见 [系统代理装配](../src-tauri/src/system_proxy.rs)。

两种形态都把 `LAZYGOAL_ALLOWED_ORIGINS` 设为 `tauri://localhost,http://127.0.0.1:1430`。sidecar 只接受这两个页面源，Bearer 令牌仍是唯一鉴权。

## 打包与签名

随包 Node.js 22.22.2 经 SHA-256 校验。应用只启动 desktop-sidecar.mjs。它从同一目录装载数据库线程及领域模块，按环境启动受管 Codex 0.180.0。构建和验证见[打包说明](../README.md#打包)。

## UI harness

[固定回归](../README.md#固定回归)使用独立测试应用。仅测试构建注册受控选目录与退出命令。Linux 使用外部驱动验收[启动预览](../README.md#linux-amd64-启动预览)。

## 保存成果

[原生命令](../src-tauri/src/main.rs) `save_result` 通过系统保存面板选择文件。页面只传建议文件名和文本，取消时不写入。
