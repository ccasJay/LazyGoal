# LazyGoal

LazyGoal 是开发者在本地仓库使用的 AI 工作台。把一件具体的事交给一个 **Goal**，在对话里看进度、检查文件和改动，之后可以回到同一个 Goal 接着做。不必先学习命令行或理解 Agent 的内部结构。

**先试一个只读任务：** 在自己的示例仓库里问「找出这个项目运行测试的命令，告诉我依据，不要修改任何文件」。发送前可以在输入框旁核对模型；打开文件夹本身不会开始任务。对能写文件的任务，另行确认执行位置和权限。

![LazyGoal 首次启动：选择模型连接和项目目录](docs/images/desktop-first-goal.png)

## 启动和体验

当前适合从源码在 **Apple Silicon Mac** 上体验完整桌面端；Linux amd64 构建是启动预览，不是等价的 Agent 运行环境。没有发布下载包也可以按下列步骤构建并打开本地 `.app`。准备 Node.js、Git、Rust 与 Xcode Command Line Tools；在刚克隆的仓库根目录执行：

```bash
git switch dev
(
  set -e
  npm ci
  for lockfile in apps/*/package-lock.json packages/*/package-lock.json; do
    npm ci --prefix "${lockfile%/package-lock.json}"
  done
) && npm run desktop
```

- 有可用连接时直接点 **Open project folder…**，选择目录，进入尚未发送的 Goal 草稿。还没有连接时，可从首页选择预设，或进 **Settings → AI** 使用受支持的 ChatGPT 登录或自定义连接；创建项目并不要求 API Key。
- 以支持能力发现的 Mistral 预设为例：**选择预设 → 输入凭据 → Save and choose folder… → 选择目录 → 填写任务 → Start Goal**。只有在没有歧义且目录证实支持文本、工具与上下文容量时才预选模型；其它情况先手选。网页授权、工作区位置或审批提示可能额外需要确认。
- 返回时从侧栏进入原项目和 Goal，继续查看历史与文件。退出桌面程序会停止本机 sidecar，不意味着任务会在后台一直执行。

个人 macOS 打包、升级和 Linux 启动预览见[桌面开发与打包文档](apps/desktop/README.md)。

## 工程与模块

LazyGoal 是 Goal 驱动、可恢复的 Agent Runtime。交互 Goal 在 LazyGoal Desktop 中使用；`node bin/lazygoal.cjs` 列出当前 CLI 命令，`metrics refresh --scope packages/runtime`（或 `apps/goal-server`、`apps/goal-board`）采集 ArchViewer CRAP 快照，产品实测仅通过独立的 opt-in npm 入口启动。依赖与常用脚本见 [package.json](./package.json)。

**提交前**：按上文安装依赖，在仓库根目录运行 `npm run check:quick`。先用根目录的 TypeScript 检查 Goal Server，再用 Goal Board 自己的版本检查前端。遇错即停，不安装 Git hook，也不替代相关测试。

**PR 检查**：在功能分支开发，PR 保持 Draft 时跳过两项[全量检查](.github/workflows/ci.yml)。标记 Ready、直接创建或重开非草稿 PR，以及就绪后每次推送，都会检查当前 PR 的合并结果。新运行会请求取消同一 PR 的旧运行，转回 Draft 时也一样。推送到 `dev` 或 `main`、合并队列请求检查和手动运行不受草稿状态影响。

**合并前**，核对最新提交的 `Checks`（macOS）和 `Linux 桌面启动预览 (amd64)` 均已通过。如需 GitHub 强制拦截，在目标分支规则中要求这两项正式检查，不要选草稿的跳过项。

确定性回归由 `npm test` 按 `packages/<pkg>/test/`、`apps/*/test/`、`prompt-evaluation/engine/test/`、`scripts/*.test.mjs` 和 Desktop 会话逻辑测试目录 发现测试；各单元以源码相对路径互相消费，不依赖项目构建产物，产物目录（`dist`/`lib`/`build`）不参与模块解析与依赖检查。

当前实现的领域状态与恢复见 [Runtime](./packages/runtime/notes/overview.md)，服务装配见 [Goal Server](./apps/goal-server/notes/overview.md)。各单元的说明和语义表由自身维护：

- [Desktop 宿主](apps/desktop/README.md)
- [Goal Board](apps/goal-board/README.md)
- [Goal Server](apps/goal-server/README.md)
- [产品实测](benchmarks/README.md)
- [Harbor 能力评测（独立安装）](integrations/harbor/README.md)
- [ACP 服务与客户端](packages/acp/README.md)
- [Agent 默认装配](packages/agent/README.md)
- [浏览器服务边界](packages/browser/README.md)
- [配置解析](packages/config/README.md)
- [上下文预算](packages/context-budget/README.md)
- [上下文检索](packages/context-retrieval/README.md)
- [通用 JSON 原语](packages/contracts/README.md)
- [契约运行时绑定](packages/contract-binding/README.md)
- [构建期契约 Catalog](contracts/README.md)
- [独立执行核心](packages/agent-execution/README.md)
- [执行控制](packages/execution-control/README.md)
- [执行事件流](packages/execution-stream/README.md)
- [HTTP 宿主](packages/http/README.md)
- [模型默认装配](packages/llm/README.md)
- [LLM 核心契约](packages/llm-core/README.md)
- [Chat Completions 线格式](packages/wire-chat-completions/README.md)
- [OpenAI Responses 线格式](packages/wire-openai-responses/README.md)
- [Anthropic Messages 线格式](packages/wire-anthropic-messages/README.md)
- [Google GenerateContent 线格式](packages/wire-google-generate-content/README.md)
- [供应商适配层](packages/llm-adapters/README.md)
- [Gemini 适配](packages/llm-google/README.md)
- [模型调用](packages/model-call/README.md)
- [模型目录](packages/model-catalog/README.md)
- [模型上下文组装](packages/model-context/README.md)
- [模型协议契约](packages/model-contracts/README.md)
- [模型执行协调](packages/model-execution/README.md)
- [模型请求准备](packages/model-request/README.md)
- [模型响应解码](packages/model-response/README.md)
- [模型视图](packages/model-view/README.md)
- [权限档位与边界判定](packages/permission/README.md)
- [进程会话运行时](packages/process-runtime/README.md)
- [Prompt 渲染](packages/prompt-renderer/README.md)
- [Prompt Bundle](packages/prompt-bundle/README.md)
- [Goal Runtime](packages/runtime/README.md)
- [沙箱执行](packages/sandbox/README.md)
- [Spec 写作](packages/spec-writing/README.md)
- [会话指标](packages/session-metrics/README.md)
- [斜杠命令](packages/slash-command/README.md)
- [持久化实现](packages/storage/README.md)
- [工具核心](packages/tool-core/README.md)
- [内置工具](packages/tools/README.md)
- [Web 传输契约](packages/web-contracts/README.md)
- [结构化工作记忆](packages/working-memory/README.md)
- [GEPA 优化](prompt-evaluation/gepa/README.md)
- [Harness2 优化](prompt-evaluation/harness2/README.md)

Context 检索与恢复是产品机制，由 [Context Retrieval](packages/context-retrieval/README.md) 和 Runtime 回归验证；不在产品实测中做旧研究评测。
