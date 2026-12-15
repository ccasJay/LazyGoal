# 文件搜索效率评测流程

[评测入口](../file-search.run.ts)由维护者显式启动，不接入默认回归和优化器。评测对象是模型经 LazyGoal 找到正确文件的过程，包含工具选择与后续核对。无需修改源码或解决题面所述故障。

## 语料与出题

[题库](../file-search.cases.ts)从固定 Git 提交中选取指定模块 `src` 和 `test` 下的常规 TypeScript 与 TSX 文件，排除 `generated`。每题在全新临时工作区解包同一份归档，工作区不包含 Git 历史、未提交改动、评测代码或用户 Home。

每道题有唯一 ID、来源、意图、目标路径与校验片段、离线查询。运行前核对目标路径及片段。实跑时不向模型提供标准答案和参考查询。离线回放使用预写查询和已知答案，工具仍要实际返回目标路径才通过。

`draft` 通过 [Storage Codec](../../../packages/storage/src/goal-snapshot-codec.ts) 校验显式指定的快照，只提取 `definition.intent`，不恢复原会话。出题者按授权核实后续用户澄清，并按[出题规则](../../AGENTS.md#从真实-goal-出题)脱敏和核对答案。

## 执行与权限

[执行器](../file-search.runtime.ts)复用 [Goal Server 无界面装配](../../../apps/goal-server/src/runtime/index.ts) 和 [Goal Runtime](../../../packages/runtime/README.md)。每题独立创建临时 Home、工作区、数据目录与 Goal。使用[正式 Agent 定义](../../../apps/goal-server/notes/overview.md#正式-agent-定义)，场景仅允许 `list_directory`、`find_files`、`search_code` 和 `read_file`。核验路径和 JSON 格式要求随题目输入提交，不改 Agent 系统提示。运行结束关闭 Runtime，清理临时目录。

实跑前由宿主检查授权。凭据不进入评测工作区或报告。预检失败时，批次诊断中的 `error.stage` 为 `authorization`，所有选题保持待运行。模型请求失败中止批次。等待、超时、步数耗尽以及不合格交付记为该题未通过。

## 判分与效率

[判分器](../file-search.grade.ts)只取本次 Run 的最终答复。要求 JSON 字符串数组，使用仓库相对路径，按集合比较，顺序和重复路径不影响结果。Run 完成、目标无遗漏、无多报且所有目标都在成功的工具结果中出现过才通过。检查的是定位文件的能力；路径被列出不表示模型已阅读或理解正文。

| 字段 | 口径 |
| --- | --- |
| `score` | `valid` 表示格式有效。`precision` 为正确路径数除以提交路径数，空答案记 0；`recall` 为正确路径数除以目标数。`missing` 和 `extra` 分别列出漏报和多报。 |
| `search.unseen` | 从未出现在成功工具输出里的目标路径。模型自述、请求参数和未提交事件不作命中证据。 |
| `toolCalls`、`callsToFirstHit`、`callsToAllHits` | 以已提交的 `tool_finished` 顺序从 1 起计，包含返回失败的文件工具调用。后两项分别是首次出现任一目标、全部目标都已出现时的累计次数，未达到时为 `null`。工具发现和阶段决策另计入 Run 步数。 |
| `firstHitMs`、`allHitsMs` | 从 `run_started` 到首次命中、集齐目标的工具返回时间，包含模型决策耗时。未命中或缺少开始时间时为 `null`。 |
| `repeatedCalls` | 同一工具、相同规范化 JSON 参数在首次之后的调用次数，翻页游标变化不算重复。 |
| `readChars`、`returnedBytes` | 前者只累计 `read_file` 正文的 UTF-16 单元数，后者累计所有工具 Observation 的 JSON UTF-8 字节数。两者均不代表物理磁盘读取量。 |
| `search.tools` | 每次返回的命中、截断、扫描项数和文件数（工具提供时）。耗时按同一 Action 的已提交开始和结束时间戳相减，缺少开始事件时为 `null`。 |
| `evidence` | Run 状态、实际候选工具 ID、步数和从启动到返回的总耗时，包含模型请求，不含解包与判分。批次指纹包含实际题目输入。用量取[会话指标](../../../packages/session-metrics/README.md)，未上报的 Token 数保留 `null`。 |

报告在每题前后原子更新。中断时 `active` 可能仍有值，`summary.pending` 包含尚未结算的当前题。只有选题全部结算且没有运行错误的实跑才发布等权 `passRate`。`meanPerPass` 仅统计成功题。比较效率时应同时报告通过率，并比较相同语料、题集和预算下共同通过的题目，不能把失败或未运行的零调用解释为更快。
