# LazyGoal × Harbor

Harbor 负责准备公开题目、创建试验环境、执行原验证器和汇总有效得分。LazyGoal 通过[通用单任务 CLI](../../apps/goal-server/README.md#单任务-cli)在题目镜像的原始工作目录中运行。这里不包含题目、镜像、参考解或验证器；[产品实测](../../benchmarks/README.md)不迁入这里。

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

归档自带 Node 和 rg，目标镜像需兼容其 glibc / libstdc++，并具备 Bash、Git、procps、GNU tar 和 sha256sum。跨机器复制时，从独立可信渠道核对构建 SHA-256；归档携带 Git commit、锁文件集合指纹、Node 版本和文件清单，并记录正式 Agent ID、Prompt 指纹和 Headless 候选工具的完整顺序。打包态测试实际启动 Node、Runtime、Bash 和模拟模型；文件传输和用户切换为测试替身，不代表 Docker 隔离或正式得分。

## 本机目录与运行包

[入口](run.py)使用本机 Docker 和 Compose，支持 Linux、macOS Docker Desktop。Docker 引擎必须能运行 Linux amd64 容器。Apple Silicon 需要开启 amd64 模拟。使用本机 Unix 套接字，拒绝远程 Docker。宿主下载公开题目和镜像，试验容器关闭外网，不挂载宿主目录。

[本机配置](experiment.py)位于 LazyGoal Home 的 `harbor.yaml`。默认 Home 为 `~/.lazygoal`，可以用绝对路径 `LAZYGOAL_HOME` 指定。以下示例把题库和归档放在外置盘，结果留在所选项目中。

```yaml
data_root: /Volumes/sryhy/LazyGoal
artifact_sha256: "<可信的 64 位小写十六进制 SHA-256>"
project_id: "<已注册的 LazyGoal 项目 UUID>"
```

- `data_root` 默认为 Home 下的 `cache`。配置指向 `/Volumes/<卷名>/...` 时会检查挂载点，断盘直接停止。
- 把构建归档放在 `<data_root>/benchmarks/artifacts/<artifact_sha256>/headless.tar.gz`。若显式设置 `LAZYGOAL_HEADLESS_SHA256`，优先使用仓库构建目录下的归档并校验该摘要。改变 Runtime 后需重新构建并更新摘要，评测报告会列出归档实际包含的 Git 提交。
- 指定 `project_id` 时，结果写入 Home 下的 `projects/<project_id>/benchmarks/harbor/runs/<实验 ID>/`。省略时使用 `~/.local/state/lazygoal-harbor/<实验 ID>/`。Docker 镜像由本机 Docker 引擎管理。

## 选择题目

在 `integrations/harbor/` 运行。默认只执行对照，不调用真实模型。重复 `--task` 可以指定多道题，按给定顺序串行执行。命令行题目列表替换预设中的整份列表。重复题名会被拒绝。

```sh
uv run --frozen python run.py --dataset terminal-bench@2.0 --task fix-git
uv run --frozen python run.py --dataset terminal-bench@2.0 --task regex-log --task cancel-async-tasks
uv run --frozen python run.py --config configs/terminal-bench-small.yaml
uv run --frozen python run.py --dataset swe-bench-verified@2 --task psf__requests-1142
```

- [SWE-bench Verified](configs/swe-bench-verified.yaml) 是省略参数时的预设。[数据集修订 2](https://hub.harborframework.com/orgs/swe-bench/datasets/swe-bench-verified/2) 通过 Harbor Hub 按题名解析，要求数据集内的题目与独立查询的题目修订 2 摘要相同。题目包按内容摘要缓存在 `<data_root>/benchmarks/datasets/swe-bench-verified/`。原题 `psf__requests-1142` 额外核对已知的 Git 提交。
- [Terminal-Bench 2.0](configs/terminal-bench-small.yaml) 使用[固定 Git 提交](https://github.com/laude-institute/terminal-bench-2/tree/2fd12b88aafdd04a52c298e3940bcb189f9766d6)。运行时检查 HEAD、所选题目目录和 Harbor 任务锁。Agent 不会看到官方解答和评分脚本。预设包含一道 Git 题和两道普通目录题。

### 首次准备 Terminal-Bench

以下命令只需在新机器或新缓存目录上执行。把 `root` 换成本机已挂载的 `data_root`。已有对应提交时直接复用。

```sh
root=/Volumes/sryhy/LazyGoal
rev=2fd12b88aafdd04a52c298e3940bcb189f9766d6
dir="$root/benchmarks/datasets/terminal-bench/$rev"
git clone --no-checkout https://github.com/laude-institute/terminal-bench-2.git "$dir"
git -C "$dir" checkout --detach "$rev"
```

三道预设题的原验证器需要在运行时安装依赖。[派生镜像](terminal-bench.Dockerfile)在构建时预装工具和验证器依赖，让原测试脚本可以在断网环境运行。镜像构建只接收 Dockerfile，保留原题工作目录和文件。修改派生镜像后需重新运行全部对照。

```sh
for task in fix-git regex-log cancel-async-tasks; do
  docker build --platform linux/amd64 \
    --build-arg "TASK_IMAGE=alexgshaw/$task:20251031" \
    -t "lazygoal-tb/$task:20251031" - < terminal-bench.Dockerfile
done
```

其他题目需要根据其 `task.toml` 中的 `docker_image` 准备 `lazygoal-tb/<题名>:<原镜像标签>`。此 Dockerfile 只适用于上述三题的依赖组合。当前支持单容器、可写的 `/app`、`/workspace`、`/testbed` 或其子目录和二元判分。依赖外网、多服务或额外权限的题目需要另行适配。缓存题目不代表所有镜像都能运行。

## 模型与预算

`--config` 读取自定义 YAML，`--dataset` 选择内置预设，两者互斥。命令行的模型和预算参数覆盖 YAML 同名设置。YAML 使用下划线命名，参见[三题配置](configs/terminal-bench-small.yaml)。配置不能开启付费调用。宿主的请求预算耗尽时保留 `REQUEST_BUDGET_EXHAUSTED`，该轮不计分，不混入验证器的有效零分。

下例在所有前置对照通过后，对指定题目发起一次真实试验。仅对允许发送给所选模型的任务使用 `--live`。未指定 `--task` 时，`--live` 会对预设中的每道题各授权一次。

```sh
uv run --frozen python run.py --dataset terminal-bench@2.0 --task fix-git \
  --provider opencode-go-default --model deepseek-v4.1-flash \
  --reasoning-effort high --max-steps 24 --timeout 300 \
  --max-requests 24 --max-output-tokens 4096 --live
```

- `--provider` 是宿主 `settings.json` 中唯一的连接名。支持 OpenCode Go 与 HTTPS OpenAI Compatible 的 Chat Completions 工具模型，模型必须在该连接下配置。上游需支持流式 SSE 并返回相同模型 ID。未指定连接时，原 SWE-bench 预设从宿主环境读取 `OPENCODE_GO_API_KEY`。不要把凭据写入命令或 YAML。
- `--reasoning-effort` 由[宿主代理](model_proxy.py)写入上游请求，传入 `default` 可取消预设的强度。CLI 摘要保留本地适配器看到的 `provider-default`，Harbor 元数据的 `requestedEffort` 记录代理请求的强度。选择模型时需确认上游支持该值。
- 上例为单题正式执行的各项上限。均可调低，单位依次为步、秒、请求数和每次输出 Token。请求单次最多 512 KiB、合计最多 4 MiB，不承诺金额上限。对照使用独立固定预算。新运行包使用正式 `default` Agent，保留 Headless 原有候选工具限制。宿主核对归档、CLI stdout 和同步的 `result.json` 中 Agent ID、Prompt 指纹与每个工具 ID；候选工具不等于实际调用。旧归档仍按 `headless-coding` 校验，不宣称其提供新证据；旧 HTML 报告无需转换。新归档需使用支持上述契约的宿主适配器。

## 判分与诊断

每题重新创建容器，依次要求空操作得 0、官方参考解得 1、离线模型用四次请求通过 Bash 读写探针并得 0、取消探针在 7 秒超时后结算为取消且得 0。[适配器](lazygoal_agent.py)以非 root 身份执行 CLI，在评分前检查残留进程、同步结果和轨迹。模型代理通过 Docker 标准管道与容器回环通信，长期凭据留在宿主。

实验目录中的 `experiment.json` 保存生效参数，`summary.json` 按题记录状态。每题的 `report.html` 与各阶段的原始 Harbor 作业目录并列。仅当 Harbor 的 `reward_valid` 成立并且原验证器返回有效 0 或 1 时记录正式得分。对照通过、环境失败和无效结果的 `reward` 均为空。单题失败后继续下一题，存在未通过的题目时进程以非零状态结束。原始记录仅供本地诊断，不提交到仓库。

每个 LazyGoal 阶段的 trial `agent/` 目录在 `result.json` 与 `trajectory.jsonl` 之外还同步 `model-calls.jsonl`、`context.jsonl` 与 `tool-calls.jsonl` 三份脱敏明细，导出契约见[单任务执行](../../apps/goal-server/notes/overview.md#单任务执行)。宿主只接收这三个固定文件名的普通文件，每份至多 2 MiB；逐文件校验结构、受控值与同一 Run 身份，无效文件被拒绝，并在元数据的 `diagnostics` 和 `report.html` 中按文件记录缺口原因（`missing`、`symlink`、`not_file`、`oversize`、`unreadable`、`malformed`、`invalid`、`duplicate`、`cross_run`）。单份明细缺失或损坏只影响对应文件；既有 `result.json`、必需轨迹、隔离检查和判分门禁保持原规则，不重试模型，也不把缺口当作无调用、无工具或无增长。

模型链路诊断分开保存宿主 `modelRoute` 与 CLI `modelAdapter` 事实。宿主记录请求序号、上游 HTTP 状态、已核验模型身份、分片数、受控终态、管道写入数和 Node 环回 HTTP 回执。回执表示写完或客户端提前关闭，不能证明 CLI 解析成功；CLI 的适配器序号也不等同于宿主收到的请求序号。合成读探针额外记录只读守门判断，只允许 `probe.txt` 或指向同一文件的 `./probe.txt`，不转发被拒绝的工具动作。正式题目不启用该守门，仍使用原容器与权限边界。与现有用量和评分分开，所有诊断禁止保存请求或响应正文、工具参数、路径值、密钥及原始异常。

`report.html` 分开记录宿主适配器契约和 LazyGoal 运行包提交，按阶段展示调用数、实报用量与覆盖、上下文分项及相邻可比调用的增量、工具次数与耗时，并列出异常对应的 `callId` 或 `actionId` 与事件序号；CLI 终态、模型/工具错误、环境异常和验证器得分分别标注。适配器错误单列 CLI 本地尝试序号及稳定代码，缺少有效记录时标为未知，不推断对应的宿主请求或模型调用。完整响应、已提交决策和纠错反馈分别计数。截断时确认收到的用量仅在失败响应栏展示，缺失和未保留记录计入未知，不并入完整响应用量。明细只包含内部安全标识、所选模型与工具名、枚举、时间和数值，不包含任务正文、模型正文、工具参数或凭据。
