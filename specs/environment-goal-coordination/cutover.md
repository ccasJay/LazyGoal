# 桌面入口与旧调用方切换条件

在已登记、已设主目录的项目中，从项目列表或项目工作区点击 **Assistant**。在该环境填写目标、逐项验收条件和模型请求预算，点击 **Choose model** 选择具名连接与模型，再点击 **Delegate**。面板可查看各 Goal 的用量、候选提交与验收状态，也能批准或拒绝 Supervisor 的具体请求。Worker 停止运行不等于验收通过。未配置可用模型、挂载丢失或没有核准的独立检查，均不能报告任务已通过验收。

草稿由当前窗口按环境保留，切换环境或 sidecar 重连不会将 A 的输入交给 B。关闭桌面窗口不承诺保留草稿。目标、决定和待投递通知保存在独立的协调数据库；旧 Goal 不会自动搬迁或运行。权限答复绑定原 Goal、委派和操作，不等于开放该工具，也不替代沙箱。拒绝不会增加预算。

## 保留旧入口的证据门槛

当前 Assistant 为可选入口，不替换旧工作区。同一份旧数据只由旧实现写；新数据库不读取或覆写旧检查点。旧代码由对应模块维护者在以下条件各自满足后删除，而不是看到没有源码引用就删除。

模型选择仅随本 Goal 持久，Supervisor 与其 Worker 共用。不会从 GEPA 的顶层选项或第一个 Provider 猜测；设置改变导致旧选型不可用时不改派到别的连接。

| 调用方 | 仍需验收的真实入口和行为 |
| --- | --- |
| [Headless CLI](../../apps/goal-server/src/headless.ts)、[Harbor](../../integrations/harbor)、[file-search](../../benchmarks/file-search) | 调用打包的 CLI；核对输出、预算、信号、退出码和产物。旧 CLI 仍有产品 Runtime 调用方，独立核心测试不能证明可删除。 |
| [原生 Worker](../../apps/goal-server/src/runtime/worker-scheduler.ts)、[Trigger](../../packages/storage/src/trigger-store.ts) | 验证真实子进程启动、按原委派恢复、结果未知不重跑，以及迟到停止不作用于新 Run。核对现有排队和恢复记录的读者与写者，保留旧项目可启动。 |
| [Desktop](../../apps/goal-server/src/desktop-http.ts)、[Goal Board](../../apps/goal-board/src/main.tsx) | 在可执行项目的原生窗口验证接模型、目录与设置、三 Goal 委派、授权与加额、停止与恢复、未知操作确认；切换环境及重连后复核草稿、待决定、订阅、文件、差异、轨迹和指标。Chromium、HTTP 或 Linux 启动预览不等于此项通过。通过后才能切换默认入口。 |
| [浏览器会话](../../apps/goal-server/src/browser-session-port.ts)、[旧项目装配](../../apps/goal-server/src/project-instance.ts) | 核对导出和实际嵌入者、动态加载、SSE 创建/注销、快照恢复、重复投递和资源清理，复测跨实例接管。 |
| [管理脚本](../../scripts/reset-legacy-goal-layout.ts)、[诊断脚本](../../scripts/prune-model-inputs.ts)、[上下文评测](../../scripts/benchmark-context-retrieval.ts) | 用隔离旧数据副本执行；验证脚本不会误读或删除新协调数据，再决定迁移还是退出。 |

尚未取得原生验收时保留原有路由、事件及存储键。即使独立检查通过，也不等于允许向用户当前分支写回。

Assistant 面板的暂停、恢复和取消都携带在界面上看到的委派、Run 与运行代次；旧按钮不能控制替换后的 Run。若文件操作可能已执行但没有收据，面板允许人核对实际文件后提交所见结果。该记录只对应原操作，不会重放写入、改变验收结论或证明测试通过。其他未知工具没有通用的“继续重试”入口。

**复验方式。** 从仓库根运行 `node --import tsx --test apps/goal-server/test/desktop-assistant*.test.ts apps/goal-board/test/assistant-drafts.test.ts`。它会在临时目录启动正常 Desktop HTTP 服务和独立 Worker 子进程，不使用个人模型凭据。传输回归显式选择 localhost 脚本模型：Worker 读随机文件、用尽一次预算、收到追加预算后在原连接读到工具结果。断言共两次模型请求、用户分支不变、结果仍未经独立验收。手动点击路径：项目列表 → Assistant → 在 A 填入草稿 → 切 B 填另一份 → 切回 A 选择连接与模型后委托 → 拒绝 A 的预算请求 → 切回 B，确认文本保留且列表没有 A 的 Goal。生产 Board + Chromium + 真实测试 sidecar 已走过该路径；原生 Tauri 连接与重启仍须在同一提交的 macOS 包验证。点“核对结果”只可提交已观察的事实，不要把范围扩大到别的操作。
