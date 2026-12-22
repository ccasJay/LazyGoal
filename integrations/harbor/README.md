# LazyGoal × Harbor

Harbor 负责准备公开题目、创建试验环境、执行原验证器和汇总有效得分。LazyGoal 通过[通用单任务 CLI](../../apps/goal-server/README.md#单任务-cli)在题目镜像的原始工作目录中运行。这里不包含题目、镜像、参考解或验证器；[产品实测](../../benchmarks/README.md)不迁入这里。

## 先运行离线测试

使用 Python 3.12 和 uv。在该目录安装锁定依赖：

```sh
cd integrations/harbor
uv sync --frozen
uv run --frozen python -m unittest discover -s tests -v
```

前置测试检查 Harbor 的真实配置加载、异常分类与运行门禁，替代下载、Docker 和模型。打包态测试需要可信的运行包。Linux x64 构建机安装 Node 24.24.0、Git、GNU tar 和 sha256sum，在干净的仓库根目录执行：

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

## 在 Harbor Viewer 中查看

实验退出或暂停时由[结果发布](viewer_jobs.py)写入可重建的本地 `viewer-jobs/` 目录。在本目录运行本机只读 Viewer：

```sh
uv run --frozen python viewer.py --port 8819
```

打开 [Harbor Viewer](http://127.0.0.1:8819/)。它加载 Harbor 0.28.0 原生界面，展示已结算的 Job、Trial、Trajectory、Verifier、Files 与 Compare。

- 发布视图按实验生成一个 Job，目录名和 Job 名包含数据集、模型、完整实验 ID 与阶段（`live` 或 `offline`）。`run.py` 退出或暂停时打印 `Viewer job:`；旧实验会由 Viewer 启动时补发。未结算题、attempt 历史、对照门禁与单题 `report.html` 不在原生 Viewer 中，查看实验目录的 `summary.json`、各题 `state.json` 和 `report.html`，操作使用下文的 `run.py` 命令。
- 结果发布使用结果根目录旁的 `viewer-jobs/`（未配置 `project_id` 时为其下的 `.viewer-jobs/`）作为本地视图，以硬链接引用已结算的普通文件。旧实验可以浏览原有数据，缺失的正文无法重建。
- Viewer 只监听本机且只允许 `GET` 与 `HEAD`；Harbor 原生的启动、上传、删除和分析等写入口在此模式下禁用。

### 续跑与缓存

```sh
uv run --frozen python run.py --config configs/terminal-bench-4.1.0.yaml --parallel 2
uv run --frozen python run.py --pause "$experiment_id"
uv run --frozen python run.py --resume "$experiment_id"
uv run --frozen python run.py --resume "$live_experiment_id" --live
```

[实验调度](run.py)为同一实验加互斥锁。暂停写入停止标记，当前题结算后退出并停止领取新题；恢复需要重新执行原实验，live 模式仍需显式 `--live`。每题在阶段切换时原子更新 `state.json`。首次尝试保存在原题目目录，后续尝试写在该题的 `attempts/<序号>/`，每次都保留 `attempt.json`。恢复时核对归档摘要、实验参数与 live 模式，跳过已计分或已完成的题。中断题在新容器中重新执行，先前失败记录保留。缺少配置指纹的历史批次只供查看。

[对照记录](lifecycle.py)保存在实验根目录同级的 `.controls/`。按题目摘要、平台、镜像 ID、隔离配置与校验规则匹配；离线探针另核对归档及适配器指纹。仅成功且原 Trial 证据摘要一致时复用。镜像无法固定时重新执行。正式试验总在新容器内重新核验环境、工作区和授权。用 `--refresh-controls` 强制重验。

## 选择题目

在 `integrations/harbor/` 运行。默认只执行对照，不调用真实模型。重复 `--task` 可以指定多道题，默认由两个独立进程并行执行，`--parallel 1` 可限制为单进程。性能题 `nextjs-performance` 在本批其他题结束后独占执行。命令行题目列表替换预设中的整份列表。重复题名会被拒绝。

```sh
uv run --frozen python run.py --dataset terminal-bench@2.0 --task fix-git
uv run --frozen python run.py --dataset terminal-bench@2.0 --task regex-log --task cancel-async-tasks
uv run --frozen python run.py --config configs/terminal-bench-small.yaml
uv run --frozen python run.py --config configs/terminal-bench-4.1.0.yaml
uv run --frozen python run.py --dataset swe-bench-verified@2 --task psf__requests-1142
```

- [SWE-bench Verified](configs/swe-bench-verified.yaml) 是省略参数时的预设。[数据集修订 2](https://hub.harborframework.com/orgs/swe-bench/datasets/swe-bench-verified/2) 通过 Harbor Hub 按题名解析，要求数据集内的题目与独立查询的题目修订 2 摘要相同。题目包按内容摘要缓存在 `<data_root>/benchmarks/datasets/swe-bench-verified/`。原题 `psf__requests-1142` 额外核对已知的 Git 提交。
- [Terminal-Bench 2.0](configs/terminal-bench-small.yaml) 使用[固定 Git 提交](https://github.com/laude-institute/terminal-bench-2/tree/2fd12b88aafdd04a52c298e3940bcb189f9766d6)。运行时检查 HEAD、所选题目目录和 Harbor 任务锁。Agent 不会看到官方解答和评分脚本。预设包含一道 Git 题和两道普通目录题。
- [Terminal-Bench 4.1.0](configs/terminal-bench-4.1.0.yaml) 固定到 [harbor-framework/terminal-bench 的 v4.1.0 标签](https://github.com/harbor-framework/terminal-bench/tree/v4.1.0)（提交 `4070d6cef56a7d20cb5dc98d5e10ada88a6b9440`），题目位于 `tasks/`。题目环境与独立验证器都由 `environment/Dockerfile` 和 `tests/Dockerfile` 构建，要求二元判分。该预设独立限制 96 步、24 次模型请求、900 秒和单次输出 16,384 tokens。预设覆盖 `react-lead-form`、`nextjs-performance`、`vf2-speedup-networkx`、`ks-solver-cpp`、`vba-userform-port`、`layout-config-recreation`、`layout-config-recreation2`、`session-window-debug`、`retro-console-soc` 和 `cargo-flight-dispatch`。除 `nextjs-performance` 外不支持带额外 compose 服务的题目；`nextjs-performance` 的 `warehouse-api` 伴随服务会并入代理镜像，运行覆盖移除该服务和 `depends_on`，并在主容器内启动它。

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

### 首次准备 Terminal-Bench 4.1.0

把 `root` 换成本机已挂载的 `data_root`。已有对应提交时直接复用：

```sh
root=/Volumes/sryhy/LazyGoal
rev=4070d6cef56a7d20cb5dc98d5e10ada88a6b9440
dir="$root/benchmarks/datasets/terminal-bench/$rev"
git clone --depth 1 --branch v4.1.0 https://github.com/harbor-framework/terminal-bench.git "$dir"
git -C "$dir" rev-parse HEAD
```

4.1.0 题目没有预置 `docker_image`。每道题先从 `tasks/<题名>/environment/Dockerfile` 构建基础镜像，再用 [代理镜像 Dockerfile](terminal-bench-v4-agent.Dockerfile) 补齐 `procps`、`libstdc++6`、`bash` 等 Headless CLI 运行所需工具，标签为 `lazygoal-tb/<题名>:<task.toml 中的任务版本>`，例如 `lazygoal-tb/react-lead-form:2.3.0`。`nextjs-performance` 还需构建 `Dockerfile.api` 基础镜像，并用 [伴随服务 Dockerfile](terminal-bench-v4-nextjs.Dockerfile) 将 `warehouse-api` 服务端并入代理镜像。镜像缺失时题目在启动阶段失败，不计分。

```sh
cd integrations/harbor
root=/Volumes/sryhy/LazyGoal
rev=4070d6cef56a7d20cb5dc98d5e10ada88a6b9440
task=react-lead-form
version=2.3.0
tasks_dir=$root/benchmarks/datasets/terminal-bench/$rev/tasks
docker build --platform linux/amd64 -t "lazygoal-tb-base/$task:$version" \
  -f "$tasks_dir/$task/environment/Dockerfile" "$tasks_dir/$task/environment"
docker build --platform linux/amd64 \
  --build-arg "TASK_IMAGE=lazygoal-tb-base/$task:$version" \
  -t "lazygoal-tb/$task:$version" - < terminal-bench-v4-agent.Dockerfile
```

`nextjs-performance` 的镜像构建把 `Dockerfile.api` 基础镜像传给 `API_IMAGE`，其余步骤相同。

每道题还需要从 `tasks/<题名>/tests/Dockerfile` 构建独立验证器镜像 `lazygoal-tb-verifier/<题名>:<版本>`：

```sh
docker build --platform linux/amd64 \
  -t "lazygoal-tb-verifier/$task:$version" \
  -f "$tasks_dir/$task/tests/Dockerfile" "$tasks_dir/$task/tests"
```

运行时把选中题目复制到输出目录的临时 `.tasks-*/tasks/`；若本机存在对应版本的验证器镜像，[入口](run.py)会在副本的 `task.toml` 注入 `[verifier.environment].docker_image`。验证器镜像缺失或版本不一致时，Harbor 在试验启动阶段构建 `tests/Dockerfile`，容易超过环境构建超时。

在 Apple Silicon 的 Rosetta 下运行 linux/amd64 验证器时，`nextjs-performance`、`vf2-speedup-networkx` 和 `vba-userform-port` 的验证脚本调用 `pidfd_open` 会收到 `ENOSYS`，验证器镜像的 `/tests` 脚本需提供回退；`nextjs-performance` 的耗时阈值按原生 x86 速度设定，模拟运行需按比例放宽；`layout-config-recreation` 的 `/tmp/google_fonts_cache` 需包含锁定版本中的 DM Sans、League Spartan 与 Poppins 字体。

## 模型与预算

`--config` 读取自定义 YAML，`--dataset` 选择内置预设，两者互斥。命令行的模型和预算参数覆盖 YAML 同名设置。YAML 使用下划线命名，参见[三题配置](configs/terminal-bench-small.yaml)。配置不能开启付费调用。宿主的请求预算耗尽时保留 `REQUEST_BUDGET_EXHAUSTED`，该轮不计分，不混入验证器的有效零分。三份预设默认使用 `deepseek-v4.1-flash` 与 `reasoning_effort: high`（OpenCode Go 的 DeepSeek V4.1 Flash 1217）；SWE-bench 预设未指定连接时仍从 `OPENCODE_GO_API_KEY` 读取凭据。

下例在所有前置对照通过后，对指定题目发起一次真实试验。仅对允许发送给所选模型的任务使用 `--live`。未指定 `--task` 时，`--live` 会对预设中的每道题各授权一次。

```sh
uv run --frozen python run.py --dataset terminal-bench@2.0 --task fix-git \
  --provider opencode-go-default --model deepseek-v4.1-flash \
  --reasoning-effort high --max-steps 24 --timeout 300 \
  --max-requests 24 --max-output-tokens 4096 --live
```

- `--provider` 是宿主 `settings.json` 中唯一的连接名。支持 OpenCode Go 与 HTTPS OpenAI Compatible 的 Chat Completions 工具模型，模型必须在该连接下配置。正式请求收到 HTTP 408、429 或 5xx 时，代理保留剩余请求额度，转发秒数形式的 Retry-After，重试由 Runtime 决定且逐次计入预算。上游需支持流式 SSE 并返回相同模型 ID。上下文压缩通过相同连接发送仅含 system 和 user 文本的无工具请求，接收有界 JSON 响应并计入请求预算。未指定连接时，原 SWE-bench 预设从宿主环境读取 `OPENCODE_GO_API_KEY`。不要把凭据写入命令或 YAML。
- `--reasoning-effort` 指定 Headless 的推理档位，传入 `default` 则使用供应商默认值。宿主按连接能力校验所选档位，显式配置时只允许该确切档位通过，请求不能切换到其它档位；未配置时沿用供应商默认值。压缩沿用相同选择。未声明能力的 OpenCode Go `deepseek-v4.1-flash` 仅认可已验证的 high 和 max；显式选择后只允许该档位。CLI 摘要保留所选档位，`modelRoute` 分别记录逐次请求档位、上游推理／正文／工具参数字符数及可选推理 token 数。环回桥从诊断请求头提取调用 UUID 和纠错序号，宿主不向上游传递该标识。首次非空输出、正文、工具参数的毫秒数从宿主受理请求起算，未观测到时为 null。`reasoningFieldSeen` 单独表示是否见到推理字段。字符数统计收到的字符串片段，零不代表上游没有内部推理。未提供的 token 数为未知。代理不保存这些片段的原文。
- 上例采用默认预算。单题最多 128 步、900 秒、48 次请求，每次最多输出 16384 Token。Harbor 为正式 Agent 额外预留 30 秒用于启动和清理。单次 SSE 响应在 4096 Token 以内限 2 MiB，超过后按输出预算同比例扩大，最高 8 MiB。单次输出上限超过 4096 Token 时，上游读取空闲超时从 60 秒延长到 180 秒，整题仍受执行时限约束。请求单次最多 512 KiB。请求预算不超过 24 次时合计最多 4 MiB，超过 24 次时按每次 512 KiB 计算总上限，最多 24 MiB，不承诺金额上限。对照使用独立固定预算。新运行包使用正式 `default` Agent，保留 Headless 原有候选工具限制。宿主核对归档、CLI stdout 和同步的 `result.json` 中 Agent ID、Prompt 指纹与每个工具 ID；候选工具不等于实际调用。旧归档仍按 `headless-coding` 校验，不宣称其提供新证据；旧 HTML 报告无需转换。新归档需使用支持上述契约的宿主适配器。

## 轨迹与预算收束

CLI 的 `verification.lastCheck` 记录最近可识别的检查，`requestedTests` 核对用户明确要求的测试。两项都不决定 Harbor 的 Reward。

新归档在本地 `agent/trajectory.jsonl` 逐行保留完整已提交事件，含模型响应、工具参数及工具实际返回的 Observation。[ATIF 导出](atif.py)生成 `agent/trajectory.json` 供原生 Trajectory 页查看对话和关联工具结果。工具自身截断前的内容与未提交的模型片段无法从事件还原。两份轨迹可能包含任务和工作区中的敏感内容，保存在私有实验目录，避免公开共享。下文的脱敏规则仅适用于摘要和专用诊断。

Headless 在下一次模型请求超出额度时中止本次 Run，导出 `request_limit`、轨迹和已有工具结果，退出码为 7。最后一次允许的响应可正常结束。宿主代理继续独立限制请求数和字节数；最终只采纳符合 Harbor 有效性规则且具备完整执行证据的成绩。

## 判分与诊断

实际执行的每个阶段使用独立容器。四个对照依次要求空操作得 0、官方参考解得 1、离线模型用四次请求通过 Bash 读写探针并得 0、取消探针在 7 秒超时后得 0。取消探针要求三次离线请求、一次工具调用和 `AgentTimeoutError`。按 [Headless 终态契约](../../apps/goal-server/src/headless-outcomes.json)核对 `timeout` 对应的 Run 状态与终止原因。耗尽时限时接受 `failed` 和 `time_limit_exceeded`，取消时接受 `cancelled` 和 `user_interrupt` 或 `cancelled`。[适配器](lazygoal_agent.py)以非 root 身份执行 CLI，在评分前检查残留进程、同步结果和轨迹。模型代理通过 Docker 标准管道与容器回环通信，长期凭据留在宿主。

实验目录中的 `experiment.json` 保存生效参数，`summary.json` 按题记录状态。每题的 `report.html` 与各阶段的原始 Harbor 作业目录并列。仅当 Harbor 的 `reward_valid` 成立并且原验证器返回有效 0 或 1 时记录正式得分。对照通过、环境失败和无效结果的 `reward` 均为空。单题失败后继续下一题，存在未通过的题目时进程以非零状态结束。原始记录仅供本地诊断，不提交到仓库。

每个 LazyGoal 阶段的 trial `agent/` 目录在 `result.json` 与 `trajectory.jsonl` 之外还同步 `model-calls.jsonl`、`context.jsonl` 与 `tool-calls.jsonl` 三份脱敏明细，导出契约见[单任务执行](../../apps/goal-server/notes/overview.md#单任务执行)。宿主只接收这三个固定文件名的普通文件，每份至多 2 MiB；逐文件校验结构、受控值与同一 Run 身份，无效文件被拒绝，并在元数据的 `diagnostics` 和 `report.html` 中按文件记录缺口原因（`missing`、`symlink`、`not_file`、`oversize`、`unreadable`、`malformed`、`invalid`、`duplicate`、`cross_run`）。单份明细缺失或损坏只影响对应文件；既有 `result.json`、必需轨迹、隔离检查和判分门禁保持原规则，不重试模型，也不把缺口当作无调用、无工具或无增长。

模型链路诊断分开保存宿主 `modelRoute` 与 CLI `modelAdapter` 事实。宿主用 `rejectionRule` 区分请求结构、压缩结构、推理档位和预算拒绝，拒绝原因不包含请求正文。宿主记录请求序号、上游 HTTP 状态、已核验模型身份、分片数、受控终态、管道写入数和 Node 环回 HTTP 回执。回执表示写完或客户端提前关闭，不能证明 CLI 解析成功；CLI 的适配器序号也不等同于宿主收到的请求序号。合成读探针额外记录只读守门判断，只允许 `probe.txt` 或指向同一文件的 `./probe.txt`，不转发被拒绝的工具动作。正式题目不启用该守门，仍使用原容器与权限边界。与现有用量和评分分开，所有诊断禁止保存请求或响应正文、工具参数、路径值、密钥及原始异常。

`report.html` 分开记录宿主适配器契约和 LazyGoal 运行包提交，按阶段展示调用数、实报用量与覆盖、上下文分项及相邻可比调用的增量、工具次数与耗时，并列出异常对应的 `callId` 或 `actionId` 与事件序号；CLI 终态、模型/工具错误、环境异常和验证器得分分别标注。适配器错误单列 CLI 本地尝试序号及稳定代码，缺少有效记录时标为未知，不推断对应的宿主请求或模型调用。完整响应、已提交决策和纠错反馈分别计数。截断时确认收到的用量仅在失败响应栏展示，缺失和未保留记录计入未知，不并入完整响应用量。明细只包含内部安全标识、所选模型与工具名、枚举、时间和数值，不包含任务正文、模型正文、工具参数或凭据。

### 终态与请求边界

适配器读取 [Headless 退出协议](../../apps/goal-server/src/headless-outcomes.json)。进程停止、写入者清理通过后先提取有大小与文件类型限制的证据，再校验 CLI 摘要和退出码。模型路由异常时，清理通过后仍尽量保留可用文件，归档缺失不覆盖原始路由错误。保留文件本身不构成评分资格。宿主只保留终结报告中的状态、原因和计数，不传递自由文本。非流式压缩与流式请求继承相同授权档位，压缩仍只允许两条纯文本消息且不得调用工具。
