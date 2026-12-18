---
name: lg-harbor-benchmark
description: '在 LazyGoal 中运行、续跑、排查或比较 Harbor Benchmark，包括 Terminal-Bench、SWE-bench Verified、Headless 归档核对和 Harbor Viewer 操作。仓库 benchmarks/ 下的产品实测、GEPA 和 Harness2 优化另有入口。'
---

# LazyGoal Harbor 评测

先从用户请求和已有实验确认题集、代码版本、模型、预算与授权范围。用户说「这 10 题」时，核对上轮的 `experiment.json` 和[十题预设](../../../integrations/harbor/configs/terminal-bench-4.1.0.yaml)，特别留意上轮的命令行覆盖值。命令在 `integrations/harbor/` 执行，构建归档时按 [Harbor 说明](../../../integrations/harbor/README.md)切换目录。用户未另行指定模型时，正式评测默认使用 `deepseek-v4.1-flash`（DeepSeek V4.1 Flash 1217）与 `reasoning_effort: high`；三份预设已按此配置，该默认值不替代用户对 `--live` 的授权。

## 选择操作

| 用户意图 | 操作 |
|---|---|
| 分析结果、比较两轮 | 只读已有证据，直接按[报告指南](references/reporting.md)分析，无需构建或启动试验。 |
| 快速验证 | 选能覆盖改动的最少题目，用 `--task` 指定。离线对照能验证执行链路，模型表现需要 live 证据。 |
| 再跑一轮、验证新源码、复测零分题 | 新建实验，保留基线。按用户范围运行全量或子集。 |
| 继续中断的实验 | 先核对运行状态。仍在运行就跟踪，已停止则按[恢复指南](references/troubleshooting.md)处理。 |

只有用户已授权相应真实模型调用时才启用 `--live`。沿用当前任务中已有的明确授权。历史实验使用过付费模型、预设包含模型名或本机有凭据，都不能单独授权新调用。仅要求分析时不要补跑。

## 核对运行环境

1. 从 `LAZYGOAL_HOME`（默认 `~/.lazygoal`）的 `harbor.yaml` 核对项目、数据盘挂载和剩余空间。检查本机 Docker、Compose、linux/amd64 支持、所选数据集修订和镜像。Terminal-Bench 4.1.0 还要检查独立验证器与伴随服务。按 [Harbor 说明](../../../integrations/harbor/README.md)准备缺项，不重复下载或重建已有资源。
2. 用下列只读命令核对实际归档。`LAZYGOAL_HEADLESS_SHA256` 会覆盖本机配置。分开记录宿主代码版本和归档提交。
   ```sh
   git rev-parse HEAD
   git status --short
   uv run --frozen python -c 'from experiment import Storage; from isolated import Artifact; a = Artifact.load(*Storage.load().artifact()); print(a.digest, a.manifest["commit"], a.manifest.get("headlessAgent"))'
   ```
3. 用户要求最新源码时，确认目标变更已进入受测版本。工作区未提交的修改不会因 HEAD 一致就自动进入归档。需要重建时按构建说明使用干净的目标源码，保留用户工作区，安装后再次核对摘要、提交与 Agent 定义。无法验证时说明差异，不把旧包的成绩归给新代码。
4. 对照生效配置核对提供商、模型、推理强度和各项预算。不要打印凭据。对比实验只改变计划验证的变量。

## 启动与跟踪

复用指向同一项目的本地 Viewer。需要查看结果时在独立进程运行 `uv run --frozen python viewer.py --port 8819`，打开 [Harbor Viewer](http://127.0.0.1:8819/)；它只读展示已结算结果。发起、暂停、续跑和 live 授权都通过 `run.py`。

以下示例只执行对照。正式评测在同一条命令末尾加 `--live`，调度器会先核验对照，无需再单独跑一轮。macOS 长任务在 CLI 命令前加 `caffeinate -dimsu`。

```sh
uv run --frozen python run.py --config configs/terminal-bench-4.1.0.yaml --parallel 2
```

- 默认两题并行。资源受限或做隔离复测时用 `--parallel 1`。调度器会让 `nextjs-performance` 在本批内独占执行，避免同时另开高负载实验。
- 由调度器校验证据并复用成功对照。仅在明确需要强制复验时使用 `--refresh-controls`，它会清除相应缓存记录。
- 记录启动输出的 `Results:` 目录和退出时打印的 `Viewer job:` 名；Viewer 链接为 `http://127.0.0.1:8819/jobs/<Job 名>`（使用实际端口）。按阶段变化汇报，长时间运行时拉长检查间隔。用单题 `state.json` 查看当前阶段，`summary.json` 在题目结算后更新。
- 需要暂停时运行 `uv run --frozen python run.py --pause "$experiment_id"`，调度器停止领取新题并等待当前题结算。要求跑完时跟踪至全部结算或遇到明确阻塞。暂停、异常或未计分时查[恢复指南](references/troubleshooting.md)，结束后按[报告指南](references/reporting.md)汇总。
