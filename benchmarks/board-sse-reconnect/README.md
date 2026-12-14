# Board SSE 生成中重连

测量 Board 重新连接后多久能看到断线期间遗漏的文字，以及生成结束前能否继续显示新增文字。每个样本在隔离项目中创建一个 Goal，脚本模型接受一次标题请求和一个生成流。[夹具](../../apps/desktop/ui-harness/support/workspace.mjs)和[场景断言](../../apps/desktop/ui-harness/support/board-reconnect.mjs)由 Desktop UI Harness 维护。

## 运行

从仓库根目录执行。需要 Apple Silicon、原生 WKWebView 和按 [Desktop 文档](../../apps/desktop/README.md) 安装的依赖。

```bash
npm run benchmark:board-sse-reconnect
npm run benchmark:board-sse-reconnect -- --samples 3
```

默认 1 次，允许 1–10 次。首次构建专用 WDIO 应用，其余样本使用同一次构建。每次另起进程和隔离 Home，不使用用户 Home、真实模型或 Provider 凭据。Linux / Dot 返回 `unsupported` 和空样本（退出 2），不构建或启动，也不以 Chromium 或 Linux 启动预览代替原生 WebView。此命令不进入默认回归。

## 正确性和时间口径

脚本将同一条回答分成五段。独立 SSE 订阅核对后台实际生成的内容，页面探针只在原 Run 的助手消息和进度摘要中查找可见文字。原生测试将窗口设为 1440 × 900，避免短摘要被截断。

1. A 在正常连接时显示。探针中止 Board 订阅并拦住重试。
2. B 在断线期间生成。独立订阅必须收到 B，此时 Board 仍只显示 A。解除拦截，等待新订阅打开且界面显示已连接。
3. 重连打点后至少等待 500 ms，然后依次放行 C1、C2。独立订阅收到每段后至少再等 1 秒，并核对原 Run 和模型流仍在运行，才允许下一段发出。
4. 放行 D 并结束生成。页面和 Snapshot 均须只有一个原 Run、一份完整有序的回答，模型流没有重复启动。

`board.postLinkFrames` 依次记录 C1、C2 在下一段放行前首次出现的位置。两段均独立可见时 `board.streamingAfterLink` 才为真。若 C1 和 C2 在放行 C2 后同时出现，第一项仍为 `null`。只在最终答复中出现也不算。此结果单独统计，场景通过只保证观测有效和最终答复完整。

位置 `generating` 表示生成中的正文，`progress` 表示折叠的进度摘要，`null` 表示观察窗口内未看到该段。进度摘要更新也能让用户看到新增文字，但无法证明正文已恢复逐字输出。

`board.middleVisibility` 记录 B 首次可见的阶段。重连打点时已出现为 `at-link`，此时 `middleVisibleWhenLinked` 为真。随后在 C1 放行前出现为 `before-next-frame`，C1 放行后、D 放行前为 `after-next-frame`，D 放行后为 `after-final-release`。`board.middleSurface` 标明 B 最先出现于生成正文、进度摘要或最终答复（`answer`）。阶段只说明观测顺序。

时间字段来自同一 WebView 页面的 `performance.now()`，单位为毫秒。

| 字段 | 起止 |
| --- | --- |
| `cutToAllow` | 中止旧 SSE 之前 → 重试门控解除之前。包括人为断线间隙、被拦重试、中段见证和测试等待。 |
| `allowToLinked` | 解除门控之前 → 探针观察到新订阅已打开且 Board 显示已连接后打点。包括轮询与 WebDriver 调用开销。 |
| `cutToLinked` | 从中止旧 SSE 之前到上述已恢复打点。 |
| `linkedToMiddle` | 从已恢复打点到页面首次观测到完整 B。打点时已可见记为 0。探针跟踪可见消息的 DOM 更新，不测屏幕像素绘制时间。 |

计时不包含应用冷启动和构建。若 B 在 C1 或更晚的片段放行后才出现，`linkedToMiddle` 会包含相应的人工等待，需结合阶段解读，不能直接推算生产环境延迟。堆样本在断线前、间隙、重连后和终态采集。浏览器不提供 JS 堆估值时记录 `unsupported`，不补零。时间和堆均不设通过阈值。

## 报告

打开 `benchmarks/.lg-report/report.html` 查看结果。每次已结算尝试在[统一测量记录](../notes/overview.md#运行结果)中占一行。只有证据通过校验的样本才写入重连与续流指标。评测进程的峰值 RSS 与页面堆采样分开记录。

支持的宿主启动时输出 Desktop 忽略产物目录内的 `report.json` 证据路径。该文件在每次尝试前后原子更新，区分 `running`、`passed`、`failed` 和未运行数；首个失败后停止，不补跑；即使 WDIO 退出 0，也要同时有合法原始样本与已验证场景的证据。若进程被打断，保留最后一次落盘状态，不能把运行中的样本当成成功或已判失败。

每个 `attempt-N/` 单独保留：

- `report.json`：现有 WDIO 执行报告，指向日志、失败截图等。若 WDIO 未启动或报告未能写出，路径可能尚不存在。
- `board-sse-reconnect.json`：通过场景断言后的原始计时、连接与持久化计数、堆采样。WDIO 未正常退出时，此文件即便存在也不纳入汇总。
- `board-sse-reconnect-evidence.json` 记录阶段、连接计数、独立订阅状态和各段放行及可见的页面时间戳。不保存正文、请求头、URL 或 Goal / Run 身份。中断可能只留下计时前的证据。
- `post-link-frame-1.png`、`post-link-frame-2.png` 和 `finished.png` 分别展示两次新增片段的观察窗口末尾及终态的合成测试界面。

`summary.observations` 按已通过的样本统计观测数 `sampleCount`、续流可见次数 `streamingAfterLinkPassed` 和各补显阶段次数 `middleVisibilityCounts`。同一次干净构建的完整通过批次至少有 3 个样本时，`summary.values` 输出四个时间字段的中位数。其余情况保留原始样本并注明未汇总原因。全部通过退出 0，失败退出 1，平台不支持或参数无效退出 2。平台不支持时在终端输出 `unsupported` JSON，不建产物目录。
