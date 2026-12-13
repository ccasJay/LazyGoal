# Board SSE 生成中重连

验证正在生成的 Goal 在 Board 订阅断开后继续运行，订阅恢复后能显示原 Run 的唯一完整答复。一个样本在隔离项目中创建一个 Goal，脚本模型接受一次标题请求、一个流，并按三个固定触发点放行首段、中段、末段。独立 SSE 订阅只见证 Run，不替代实际 Board 订阅。[夹具](../../apps/desktop/ui-harness/support/workspace.mjs)和[场景断言](../../apps/desktop/ui-harness/support/board-reconnect.mjs)仍由 Desktop UI Harness 拥有。

## 运行

从仓库根目录执行，需要已按 [Desktop 文档](../../apps/desktop/README.md) 安装依赖、Apple Silicon 与原生 WKWebView：

```bash
npm run benchmark:board-sse-reconnect
npm run benchmark:board-sse-reconnect -- --samples 3
```

默认 1 次，允许 1–10 次。首次构建专用 WDIO 应用，其余样本使用同一次构建。每次另起进程和隔离 Home，不使用用户 Home、真实模型或 Provider 凭据。Linux / Dot 返回 `unsupported` 和空样本（退出 2），不构建或启动，也不以 Chromium 或 Linux 启动预览代替原生 WebView。此命令不进入默认回归。

## 正确性和时间口径

必须观测到 Board 真正中断、重试被拦、独立订阅在间隙看到同一 Run 的中段，并在放行后看到 Board 新订阅和连接恢复。原模型流须继续且只出现一次；最终界面和 Snapshot 必须有且只有一条顺序完整的回答。在已验证的 Chromium 功能测试中，中段在恢复连接时没有立即补显。原生以 `board.middleVisibleWhenLinked` 记录实测，不把即时补播设为通过条件；最终完整不等于即时补播。

三个计时点都使用同一 WebView 页面的 `performance.now()`，单位 ms：

| 字段 | 起止 |
| --- | --- |
| `cutToAllow` | 中止旧 SSE 之前 → 重试门控解除之前。包括人为断线间隙、被拦重试、中段见证和测试等待。 |
| `allowToLinked` | 解除门控之前 → 探针观察到新订阅已打开且 Board 显示已连接后打点。包括轮询与 WebDriver 调用开销。 |
| `cutToLinked` | 从中止旧 SSE 之前到上述已恢复打点。 |

不包含应用冷启动、构建时间或最终末段提交，不用作生产用户的重连时延。堆样本在断线前、间隙、重连后和终态采集，只有浏览器提供 JS 堆估值才报告；`unsupported` 不补零，也不等于进程 RSS 或峰值。时间和堆都不设通过阈值。

## 报告

支持的宿主从启动时就输出 Desktop 忽略产物目录内的 `report.json` 路径。报告在每次尝试前后原子更新，区分 `running`、`passed`、`failed` 和未运行数；首个失败后停止，不补跑；即使 WDIO 退出 0，也要同时有合法原始样本与已验证场景的证据。若进程被打断，保留最后一次落盘状态，不能把运行中的样本当成成功或已判失败。

每个 `attempt-N/` 单独保留：

- `report.json`：现有 WDIO 执行报告，指向日志、失败截图等。若 WDIO 未启动或报告未能写出，路径可能尚不存在。
- `board-sse-reconnect.json`：通过场景断言后的原始计时、连接与持久化计数、堆采样。WDIO 未正常退出时，此文件即便存在也不纳入汇总。
- `board-sse-reconnect-evidence.json`：计时前与场景结束时落盘的阶段、连接计数及见证状态。不保存正文、请求头、URL 或 Goal / Run 身份。中断可能只留下计时前的证据。

汇总只采用同一次干净构建的完整通过批次，至少 3 个样本才输出三个时间字段的中位数。其余情况仍保留原始样本，并注明未汇总原因。全部通过退出 0；失败退出 1；平台不支持或参数无效退出 2，前者在终端输出 `unsupported` JSON，不建产物目录。
