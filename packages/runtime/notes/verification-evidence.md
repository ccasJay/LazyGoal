# 验证证据参考

[验证证据模块](../src/verification-evidence.ts)把已提交工具收据、结构化报告、只读文件与模型建议归约为内容无关、可重建的 `VerificationEvidenceRecord`。[验收条件账本](../src/acceptance-ledger.ts)只把确定性证据绑定到条件；模型关联始终是未验证建议。

## 证据类型与能力边界

| `proofKind` | 来源适配器 | 能证明 | 不能证明 |
| --- | --- | --- | --- |
| `tool_executed` | `command` | 已提交命令按要求执行并退出成功 | 功能正确性或未声明的其他条件 |
| `artifact_exists` | `file`、`command`、`json` | 目标普通文件存在；二进制/超限只保留元数据摘要 | 文件内容正确或行为正确 |
| `artifact_content` | `file`、`json`、`junit`（失败记录）、`artifact` | 已核验文本大小与 SHA-256 摘要，或结构化内容检查 | 摘要外的其他功能性质 |
| `build_result` | `build`、`json` | 构建阶段成功或失败，及有界错误/警告计数与诊断码 | 功能或行为正确性 |
| `test_result` | `command`、`junit`、`json` | 指定测试范围内的计数结论 | 未覆盖范围、全部用户要求或行为正确性 |
| `behavior_result` | `json` | 结构化报告显式声明的行为检查结果 | 未显式声明或仅由构建/测试推断的行为 |
| `numeric_metric` | `metric`、`json` | 有界指标观测；绑定目标后按单位和阈值比较 | 未提供数据或单位不匹配的推断 |
| `model_association` | `model` | 模型引用的建议位置 | 任何条件通过状态 |

`status` 只描述证据自身结果；`freshness` 独立描述其是否仍适用于当前工作区。过期证据保留可见，但不能使条件通过。证据不保存原始 stdout/stderr、报告正文或模型解释。

## 结构化验证报告 `lazygoal-verification@1`

自定义验证命令可在已提交执行期间写出 `.json` 报告，顶层只允许 `protocol` 与 `checks`，`protocol` 必须精确等于 `lazygoal-verification@1`。报告最大 128 KiB、检查数 1–16；未知字段、未知类型、非有限数值、越界作用域或计数不一致均拒绝为未验证。

```json
{
  "protocol": "lazygoal-verification@1",
  "checks": [
    { "kind": "test", "name": "unit", "status": "passed",
      "counts": { "tests": 2, "passed": 2, "failed": 0, "skipped": 0 },
      "scope": { "paths": ["src/a.ts"], "tests": ["unit"] } },
    { "kind": "build", "name": "compile", "status": "passed", "errors": 0, "warnings": 1 },
    { "kind": "artifact", "name": "report", "status": "passed", "paths": ["out/report.json"],
      "digests": [{ "path": "out/report.json", "sha256": "<64 hex>" }] },
    { "kind": "behavior", "name": "CLI answers", "status": "passed",
      "scope": { "names": ["cli.answer"] } },
    { "kind": "metric", "name": "latency", "value": 12, "unit": "ms",
      "operator": "<=", "target": 20, "status": "passed" }
  ]
}
```

- `test` 要求计数和为 `tests`，非零测试；`passed` 不允许失败或跳过测试。
- `build` 只声明构建结论；`passed` 时 `errors` 必须为 0。
- `artifact` 的路径必须是工作区内非受保护相对路径；`passed` 时逐项核验当前文件存在且声明的摘要一致。
- `behavior` 只接受显式声明；名称或 `scope.names` 可用于匹配同名通用条件。
- `metric` 的 `status` 可省略；提供时必须与按 `operator`/`target` 计算的结果一致。单位必须与条件目标一致，否则保持未验证。
- `scope.paths` 是显式声明的依赖路径范围，可用于在后续源变更与范围不相交时保留当前有效性；未声明范围时按未知依赖保守过期。

## 报告产物来源与有效期

只有已提交的非文件写入工具尝试（`bash`、`execute_program` 子调用或其他非文件写入验证工具）的 `tool_finished.metadata.workspaceDelta` 中 `created`/`modified` 的 `.xml`/`.json` 条目才可能成为报告候选。`write_file`、`edit_file`、`apply_patch` 写出的文件与模型文本不能成为报告证据。候选文件通过 Sandbox 只读句柄核验，拒绝受保护路径、链接、非普通文件、二进制、超限或与执行时摘要不一致的内容。失败命令中的报告失败可形成失败证据，但全通过报告不能覆盖命令失败。

- 单次最多读取 8 个报告（每个动作最多 4 个候选、每个 128 KiB）。
- 文本文件摘要上限 64 KiB；二进制与更大文件只保留存在与大小元数据。
- 文件证据按对应路径的最新已提交变更事件绑定序号；没有已提交变更事件的文件快照不能单独满足位于序号 0 的条件。

## 时效规则

- 工作区印记精确相等的带印记命令证据保持当前。
- 印记不同但后续只有生成目录、临时路径、受保护/排除路径变化时保留当前；存在后续非生成非临时源变更时，未知依赖范围的命令、测试与构建证据保守过期。
- 报告检查通过已提交事件跟踪后续源变更：声明了明确 `scope.paths` 且变更与范围不相交时保持当前，否则过期；报告自身摘要或后续路径变化使报告证据过期。
- 目标文件在当前工作区按只读句柄存在且摘要可核验时，文件证据绑定当前文件状态；目标缺失、受保护、链接或根不可用保持未验证。
- 工作区根缺失、不是真实路径或不是目录时失败关闭；历史缺失（`missingThroughRun`）或取消使证据时效未知/未验证。

## 确定性更新接线

`readGoalVerification` 在同一提交边界提取证据并传入验收条件账本；`decisionProgress` 把有界 `evidenceSummary`（状态/证明类型计数）附加到 `ExecutionProgress` 并进入监督摘要与 Working Context。Runner 在工具提交后、完成前、预算压力和恢复时重建同一评估；普通更新不调用模型、不写快照，也不重复双重扫描同一完成边界。`completionReview` 只复核必需缺口（用户未验证、失败或过期；阶段失败或过期），项目建议、模型关联与不可验证的通用条件不会触发或满足通过。
