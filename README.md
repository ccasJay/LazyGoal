# LazyGoal Desktop

LazyGoal 在本机把仓库任务交给多个 Codex 角色。你确认目标、允许改动的文件、检查程序和 Turn 上限后，Supervisor 会委派 Worker。工作成果保存在独立的 Git 引用中。只有独立验收通过并经 Supervisor 阅读证据、提交裁决后，目标才显示为 accepted。

## 在 Apple Silicon Mac 上启动

准备 Git、Node.js 22.22.2、Rust 和 Xcode Command Line Tools。在仓库根目录安装依赖并构建。

```bash
npm ci
for lockfile in apps/*/package-lock.json packages/*/package-lock.json; do
  npm ci --prefix "${lockfile%/package-lock.json}" || exit 1
done
npm run desktop
```

正式包自带 Node.js 和 Codex 0.180.0。Linux amd64 是启动预览，不执行 Goal。详见 [Desktop 打包与验证](apps/desktop/README.md#打包)。

## 第一个 Goal

1. 在 Connections 登录 ChatGPT、选择 OpenCode Go 预设或登记支持流式 Responses 与工具调用的连接。创建环境，选择已有提交的 Git 仓库，分别指定 Assistant、Supervisor、Worker 和 Verifier 的连接与模型。
2. 在 Assistant 对话中说明需求，例如“创建内容为 hello 的 hello.txt”。普通讨论不派发工作；若要探索仓库，先核对拟发送的文件、基线和模型连接，再决定是否同意。
3. 核对提案的写入范围、Turn 上限和验收方法，例如 `/usr/bin/grep` 与参数 `["-qx","hello","hello.txt"]`。用 **Revise** 提出修改，确认当前版本后选 **Confirm and start**。一个 Turn 可能包含多次模型请求，Turn 限额不能限制费用。
4. 在 Goals 查看额度、委派、候选提交和检查证据。可以暂停、恢复或取消委派。只能由用户批准增加额度或写入新文件。验收完成后用 `git show <候选提交>:hello.txt` 核对产物。LazyGoal 不会更新用户分支或自动推送。

建议先使用小型测试仓库。当前只允许受限路径的文本补丁，拒绝符号链接和子模块。检查器只读、断网且不能派生进程，每项最多 60 秒。需要构建目录或启动子进程的检查无法通过。运行结果未知时会停止自动重试。

## 数据和代码

独立状态位于 `$LAZYGOAL_HOME/supervision`，默认在 `~/.lazygoal/supervision`。不读取或迁移旧项目、Goal 和 Trigger。退役的自研 Harness、原 Desktop、旧规格与评测资产已移至仓库外维护，不参与本仓库构建、安装或测试。

| 模块 | 负责内容 |
| --- | --- |
| [Desktop](apps/desktop/README.md) | 窗口、单实例、启动监管和签名 |
| [Goal Board](apps/goal-board/README.md) | 环境、连接、草稿、授权和证据 |
| [Goal Server](apps/goal-server/README.md) | 调度、SQLite、A2A、Codex、Git 与独立检查 |
| [Web Contracts](packages/web-contracts/README.md) | 桌面命令和快照 |
| [HTTP](packages/http/README.md) | 回环监听和关闭 |
| [Contract Binding](packages/contract-binding/README.md) | 生成契约的读取与验证 |
| [Contracts](packages/contracts/README.md) | 共享 JSON 原语和诊断 |

运行 `npm run check:quick` 检查前后端类型，`npm test` 执行本地回归。真实模型会使用订阅或产生费用，不在自动测试中运行。
