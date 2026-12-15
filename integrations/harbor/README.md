# LazyGoal × Harbor

Harbor 负责准备公开题目、创建试验环境、执行原验证器和汇总有效得分。LazyGoal 通过[通用单任务 CLI](../../apps/goal-server/README.md#单任务-cli)在题目原有 checkout 上运行。这里不包含题目、镜像、参考解或验证器；[产品实测](../../benchmarks/README.md)不迁入这里。

## 先运行离线测试

使用 Python 3.12 和 uv。在该目录安装锁定依赖：

```sh
cd integrations/harbor
uv sync --frozen
uv run --frozen python -m unittest discover -s tests -v
```

前置测试检查 Harbor 的真实配置加载、异常分类与运行门禁，替代下载、Docker 和模型。两个打包态测试需要可信的运行包。Linux x64 构建机安装 Node 24.24.0、Git、GNU tar 和 sha256sum，在干净的仓库根目录执行：

```sh
npm ci
for lock in packages/*/package-lock.json; do npm ci --prefix "$(dirname "$lock")"; done
npm --prefix apps/goal-server run build:headless
cd integrations/harbor
export LAZYGOAL_HEADLESS_SHA256="$(cut -d ' ' -f1 ../../apps/goal-server/build/headless.tar.gz.sha256)"
uv sync --frozen
uv run --frozen python -m unittest discover -s tests -v
```

归档自带 Node 和 rg，目标镜像需兼容其 glibc / libstdc++，并具备 Bash、Git、procps、GNU tar 和 sha256sum。跨机器复制时，从独立可信渠道核对构建 SHA-256；归档携带 Git commit、锁文件集合指纹、Node 版本和文件清单。打包态测试实际启动 Node、Runtime、Bash 和模拟模型；文件传输和用户切换为测试替身，不代表 Docker 隔离或正式得分。

## 官方单题

只使用独立 Linux amd64 主机的本机 Docker 和 Compose v2。宿主可访问 Harbor Hub 与题目镜像仓库。**先完成容器与评分权限检查；不能确认实际隔离时停在离线验收。** 无 Docker 时入口会在下载题目之前停止。不要求连接个人工作区。

按上一步准备产物和摘要后，在本目录运行：

```sh
uv run --frozen python run.py
```

固定 [SWE-bench Verified 修订 2](https://hub.harborframework.com/orgs/swe-bench/datasets/swe-bench-verified/2) 的 [psf__requests-1142 修订 2](https://hub.harborframework.com/orgs/swe-bench/tasks/psf__requests-1142/2)。入口独立查询题目修订，核对数据集解析、完整摘要、Harbor 任务锁、镜像和原始 checkout。每个阶段重新创建容器，单题串行，无重试。

1. `nop`：原验证器应给有效 0 分。
2. `oracle`：官方参考解应得有效 1 分。
3. `offline`：离线模拟用 4 次请求驱动真实 Runtime 和 Bash，在原 checkout 写入并读回临时探针，原题未解决且不计能力分。
4. `offline-cancel`：确认命令已开始，触发 7 秒超时，Run 结算为取消，无残留子进程或延迟写入，原验证器仍得 0。

在同一独立主机验证这些边界后，才用 `uv run --frozen python run.py --live`。使安全凭据管理器仅向宿主进程注入 `OPENCODE_GO_API_KEY`，不要放进命令参数、结果或容器。入口重新通过全部对照，然后只允许一次 OpenCode Go `hy4-flash` 正式试验：并发 1、最多 24 步、300 秒；Harbor 外层上限 330 秒。推理强度使用提供商默认。真实模型会收到公开题目与必要的工具返回；仅限明确授权的题目。

## 边界与结果

- [适配器](lazygoal_agent.py)以非 root 身份执行 CLI。验证产物、宿主挂载、外网、用户权限、评分目录、原始 Git checkout；不克隆另一份题目。指令通过文件和 stdin 传入。独立的临时 Home、状态和日志位于 checkout 之外。在 Agent 开始阶段，评分文件和参考解不可见，评分目录对 Agent 不可写；清理后由 Harbor 准备原验证器。若镜像或验证器不符合边界，不放松隔离。
- [模型代理](model_proxy.py)只通过容器回环和 Docker 标准管道转发，容器不连接外网。长期凭据留在宿主内存。只接受指定模型和端点，同一会话，最多 24 次请求，单次 512 KiB、合计 4 MiB、每次最多输出 4096 tokens；不重试上游或追随重定向。这些是请求上界，不承诺美元花费。
- 短报告保存为宿主状态目录的 HTML；原始 Harbor 记录仅供内部诊断。CLI 的 `completed` 不等于解决题目；只有 Harbor 的 `reward_valid` 和原验证器有效 1/0 才区分解决/未解决。环境、认证与主动取消不计分。缺报 token 留空，完整输入已含缓存，不重复计费。
- Python 配置和锁文件仅在本目录使用；不进产品构建、Desktop 或日常 PR CI。不要提交运行原始记录、报告、镜像、题库或凭据。另一个项目要复用适配器时，再考虑独立发布。
