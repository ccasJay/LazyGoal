# LazyGoal GEPA Adapter

本 Python 包包含官方 `gepa==0.1.4` Adapter 及其生命周期检查工具。生产环境的 Prompt Evaluation 执行路径当前不可用：`lazygoal eval prompt` 返回不支持的错误，GEPA 的 `start`、`resume` 与内部 `worker` 命令都不启动执行。

## 环境要求

- Python 3.10–3.14
- [`uv`](https://docs.astral.sh/uv/)
- 仓库测试所需的 LazyGoal Node.js 依赖

## 确定性测试

无需 Docker、Provider 凭据或真实模型调用即可运行 Adapter 测试：

```sh
npm run test:gepa-adapter
```

这些测试也是根目录 `npm test` 回归的一部分。它们使用 fake LazyGoal CLI 与 fake Reflection Model 验证 Adapter 协议、Candidate 映射与结果处理。它们不调用真实的 Prompt Evaluation Worker。

## 可用命令分组

`lazygoal gepa preflight`、`status`、`stop`、`report` 与 `wait` 仍可用于检查或管理已有生命周期记录。它们不会启动优化运行。独立的 `lazygoal gepa reflect`、`resolve-models`、`inspect-tua` 与 `audit-tua-candidate` 辅助命令仍经 benchmarks CLI 路由。独立 benchmark 评分仍可通过 `lazygoal grade ...` 使用。

Prompt Evaluation 执行不可用期间，没有受支持的命令可启动或续接真实 GEPA 运行。
