"""本机 Docker 串行评测入口。默认只校验官方评分及离线接线。"""

import asyncio
import html
import json
import os
import re
import sys
import tomllib
from importlib.metadata import version
from pathlib import Path
from uuid import uuid4

# 本地验收从不让 LiteLLM 下载第三方模型价目表。
os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import yaml
from harbor.api.client import create_client
from harbor.api.packages import task_version
from harbor.job import Job
from harbor.models.job.config import JobConfig
from harbor.models.package.version_ref import format_content_hash
from harbor.publisher.packager import Packager
from harbor.trial.hooks import TrialHookEvent

from diagnostics import DIAGNOSTIC_FILES, read_diagnostic_rows
from experiment import SWE, TB, TB_COMMIT, Experiment, Storage, parse_args, read_yaml, terminal_directory
from isolated import (
    BASE,
    DOCKER_HOST,
    SHA,
    Artifact,
    LazyGoalEnvironmentError,
    docker,
    inspect_trial,
    local_docker,
    require,
)
from lazygoal_agent import HOST_ADAPTER_CONTRACT, LazyGoalAgent, model_adapter_evidence
from model_proxy import CANCEL, LIVE, OFFLINE, REQUEST_BUDGET_EXHAUSTED, ModelRouteError, resolve_upstream

CONTROLS = {"nop": 0, "oracle": 1}
PINNED_CHECKOUTS = {
    (SWE, "psf__requests-1142"): ("/testbed", "22623bd8c265b78b161542663ee980738441c307"),
    (TB, "fix-git"): ("/app/personal-site", "d7d3e4ba9350f634d92d39ace2b471433ee57d50"),
}
LABELS = {"nop": "空操作", "oracle": "官方参考解", OFFLINE: "离线接线", CANCEL: "超时清理", LIVE: "正式尝试"}


def config_for(stage: str, output: Path, spec: Experiment, task: str, directory: Path,
               workspace=None, checkout=None) -> JobConfig:
    raw = read_yaml(BASE / "configs/verified.yaml")
    compose = [str(BASE / "configs/isolated.yaml")]
    if spec.dataset == TB:
        raw["tasks"] = [{"path": str(directory / task)}]
        compose.append(str(output / "image.yaml"))
    else:
        raw["datasets"] = [{"name": "swe-bench/swe-bench-verified", "ref": "2",
                            "task_names": ["swe-bench/" + task], "n_tasks": 1, "download_dir": directory}]
    raw["environment"]["extra_docker_compose"] = compose
    require(stage in LABELS and raw["n_samples"] == raw["n_concurrent_trials"] == 1
            and raw["retry"]["max_retries"] == 0 and len(raw["agents"]) == 1
            and not raw["environment"]["mounts"] and not raw["environment"]["kwargs"]["auto_mounting"],
            "Expected a single isolated trial")
    if stage in CONTROLS:
        raw["agents"] = [{"name": stage}]
    else:
        live = stage == LIVE
        raw["agents"][0].update(model_name=spec.model if live else stage, kwargs={
            "workspace": workspace, "checkout": checkout,
            "max_steps": spec.max_steps if live else 4,
            "timeout_ms": spec.timeout * 1000 if live else (7000 if stage == CANCEL else 300000),
            "max_requests": spec.max_requests if live else 4,
            "max_output_tokens": spec.max_output_tokens if live else 4096,
        })
    return JobConfig.model_validate({**raw, "job_name": stage, "jobs_dir": output, "quiet": True})


async def resolve_task(spec, task, directory, output):
    if spec.dataset == TB:
        path = directory / task
        definition = tomllib.loads((path / "task.toml").read_text())
        require(definition["task"]["name"] == "terminal-bench/" + task, "Task name mismatch")
        image = definition["environment"].get("docker_image")
        require(image and ":" in image and "@" not in image, "Expected a tagged Terminal-Bench image")
        tag = image.rsplit(":", 1)[1]
        require(re.fullmatch("[a-zA-Z0-9_.-]+", tag), "Expected a tagged task image")
        prepared = f"lazygoal-tb/{task}:{tag}"
        override = {"services": {"main": {"image": prepared, "pull_policy": "never"}}}
        (output / "image.yaml").write_text(yaml.safe_dump(override))
        return "sha256:" + Packager.compute_content_hash(path)[0]
    resolved = await task_version(create_client(), organization="swe-bench", name=task, ref="2")
    require(resolved is not None and not resolved.yanked_at, "Task revision 2 is unavailable")
    return format_content_hash(resolved.content_hash)


def summarize(stage, result, model):
    error = result.exception_info.exception_type if result.exception_info else None
    rewards = result.verifier_result.rewards if result.verifier_result else {}
    score = (rewards or {}).get("reward") if result.reward_valid else None
    facts = (result.agent_result.metadata or {}).get("lazygoal", {}) if result.agent_result else {}
    if stage in CONTROLS:
        require(error is None and score == CONTROLS[stage], "Unexpected control result")
        return f"有效得分 {score:g}", None
    routes = facts.get("modelRoute")
    if stage == LIVE and isinstance(routes, list) and any(
        isinstance(row, dict) and row.get("error") == REQUEST_BUDGET_EXHAUSTED for row in routes
    ):
        raise ModelRouteError(REQUEST_BUDGET_EXHAUSTED)
    require(facts.get("model") == (model if stage == LIVE else stage), "Missing Agent evidence")
    if stage == OFFLINE:
        require(not error and score == 0 and facts["status"] == "completed"
                and facts["modelRequests"] == 4 and facts["toolCalls"] == 1, "Offline probe did not settle")
        return "接线通过，不计能力分", facts
    if stage == CANCEL:
        require(error == "AgentTimeoutError" and facts["status"] == "timeout"
                and facts["runStatus"] == "cancelled" and facts["modelRequests"] == 3
                and facts["toolCalls"] == 1 and score == 0, "Cancellation did not settle cleanly")
        return "已中断并清理，不计能力分", facts
    require(stage == LIVE and score in (0, 1) and facts["modelRequests"] > 0, "No valid live score")
    return ("有效 1 分，已解决" if score else "有效 0 分，未解决"), facts


def _cell(value):
    return html.escape("—" if value is None else str(value))


def _signed(value):
    return ("+" if value > 0 else "") + str(value)


def _state(value):
    return "未知" if value is None else ("是" if value else "否")


def _diagnostic_files(acceptance, stage, facts):
    statuses = facts.get("diagnostics") if isinstance(facts, dict) else None
    if not isinstance(statuses, dict):
        statuses = {}
    expected = {}
    if isinstance(facts, dict):
        for key in ("goalId", "runId"):
            if isinstance(facts.get(key), str):
                expected[key] = facts[key]
    trial = acceptance.trial_names.get(stage)
    agent_dir = None
    if isinstance(trial, str):
        candidate = acceptance.output / stage / trial / "agent"
        if candidate.is_dir():
            agent_dir = candidate
    files = {}
    for name in DIAGNOSTIC_FILES:
        entry = statuses.get(name)
        if isinstance(entry, dict) and entry.get("status") == "ok":
            if agent_dir is None:
                files[name] = ("gap", "missing", [])
            else:
                rows, reason = read_diagnostic_rows(agent_dir, name, expected)
                files[name] = ("ok", None, rows) if reason is None else ("gap", reason, [])
        elif isinstance(entry, dict) and entry.get("status") == "gap":
            files[name] = ("gap", entry.get("reason", "invalid"), [])
        else:
            files[name] = ("gap", "missing", [])
    return files


def _model_table(rows):
    if not rows:
        return "<p>无模型调用记录</p>"
    columns = ["调用", "阶段", "模型", "结果", "用量来源", "输入", "缓存输入", "输出",
               "估算输入", "请求耗时毫秒", "解码耗时毫秒"]
    head = "".join(f"<th>{html.escape(column)}</th>" for column in columns)
    body = []
    for row in rows:
        anomaly = (row["outcome"] != "completed" or row["gap"]
                   or row["usageSource"] in ("estimated", "unavailable", None))
        cells = [row["callId"], row["stage"], row["model"], row["outcome"] + ("+gap" if row["gap"] else ""),
                 row["usageSource"], row["inputTokens"], row["cachedInputTokens"], row["outputTokens"],
                 row["estimatedInputTokens"], row["requestDurationMs"], row["decodeDurationMs"]]
        klass = ' class="anomaly"' if anomaly else ""
        body.append(f'<tr{klass} data-call="{html.escape(row["callId"])}">'
                    + "".join(f"<td>{_cell(value)}</td>" for value in cells) + "</tr>")
    return f"<table><caption>逐调用用量（model-calls.jsonl）</caption><thead><tr>{head}</tr></thead><tbody>{''.join(body)}</tbody></table>"


def _context_table(rows):
    if not rows:
        return "<p>无上下文估算记录</p>"
    columns = ["调用", "阶段", "总数", "系统提示", "工具定义", "当前任务", "历史消息", "工具观察",
               "其他", "消息数", "工具数", "压缩", "截断", "相邻可比增量"]
    head = "".join(f"<th>{html.escape(column)}</th>" for column in columns)
    labels = [("systemPrompt", "系统提示"), ("toolDefinitions", "工具定义"),
              ("currentTask", "当前任务"), ("historyMessages", "历史消息"),
              ("toolObservations", "工具观察"), ("other", "其他")]
    body = []
    previous = None
    for row in rows:
        parts = row["parts"]
        if previous is None:
            delta = "不可比较（首个调用）"
            klass = ' class="incomparable"'
        elif previous["method"] != row["method"] or previous["unit"] != row["unit"]:
            delta = "不可比较（估算方法或单位不同）"
            klass = ' class="incomparable"'
        elif previous["stage"] != row["stage"]:
            delta = "不可比较（阶段不同）"
            klass = ' class="incomparable"'
        elif None in (previous["compaction"], previous["truncation"], row["compaction"], row["truncation"]):
            delta = "不可比较（压缩或截断状态未知）"
            klass = ' class="incomparable"'
        else:
            changes = ", ".join(
                f"{label} {_signed(row['parts'][key] - previous['parts'][key])}" for key, label in labels
            )
            delta = f"总数 {_signed(row['total'] - previous['total'])}（{changes}）"
            klass = ""
        cells = [row["callId"], row["stage"], row["total"], parts["systemPrompt"], parts["toolDefinitions"],
                 parts["currentTask"], parts["historyMessages"], parts["toolObservations"], parts["other"],
                 row["messageCount"], row["toolCount"], _state(row["compaction"]), _state(row["truncation"]), delta]
        body.append(f'<tr{klass} data-call="{html.escape(row["callId"])}">'
                    + "".join(f"<td>{_cell(value)}</td>" for value in cells) + "</tr>")
        previous = row
    return f"<table><caption>上下文估算（context.jsonl）</caption><thead><tr>{head}</tr></thead><tbody>{''.join(body)}</tbody></table>"


def _tool_table(rows):
    if not rows:
        return "<p>无工具动作记录</p>"
    columns = ["动作", "工具", "结果", "错误码", "尝试", "耗时毫秒", "输入字节", "输出字节",
               "截断", "序号范围"]
    head = "".join(f"<th>{html.escape(column)}</th>" for column in columns)
    body = []
    for row in rows:
        anomaly = row["outcome"] != "success" or row["errorCode"] is not None
        truncation = f"输入 {_state(row['inputTruncated'])} · 输出 {_state(row['outputTruncated'])}"
        cells = [row["actionId"], row["toolId"], row["outcome"], row["errorCode"], row["attempts"],
                 row["durationMs"], row["inputBytes"], row["outputBytes"], truncation,
                 f"{row['sequenceStart']}–{row['sequenceEnd']}"]
        klass = ' class="anomaly"' if anomaly else ""
        body.append(f'<tr{klass} data-action="{html.escape(row["actionId"])}">'
                    + "".join(f"<td>{_cell(value)}</td>" for value in cells) + "</tr>")
    return f"<table><caption>工具动作（tool-calls.jsonl）</caption><thead><tr>{head}</tr></thead><tbody>{''.join(body)}</tbody></table>"


class Acceptance:
    def __init__(self, output: Path, artifact: Artifact, task_digest: str, spec: Experiment, task: str, directory: Path):
        self.spec = spec
        self.task = task
        self.directory = directory
        self.output = output
        self.artifact = artifact
        self.task_digest = task_digest
        self.reward = None
        self.fingerprint = None
        self.containers = set()
        self.rows = []
        self.trial_names = {}
        self.scores = {}

    async def run_stage(self, stage: str, upstream=None):
        workspace, checkout = self.fingerprint[3:] if self.fingerprint else (None, None)
        config = config_for(stage, self.output, self.spec, self.task, self.directory, workspace, checkout)
        job = await Job.create(config)
        require(len(job) == 1, "Expected exactly one trial")
        results = []

        async def check(event: TrialHookEvent):
            task_id = event.result.task_id
            if isinstance(event.trial_name, str) and re.fullmatch(r"[A-Za-z0-9_.-]+", event.trial_name):
                self.trial_names[stage] = event.trial_name
            require(event.lock.task.digest == self.task_digest, "Task digest mismatch")
            if self.spec.dataset == TB:
                require(event.lock.task.type == "local" and task_id.get_name() == self.task,
                        "Terminal-Bench task mismatch")
                dataset = TB_COMMIT
            else:
                dataset = config.datasets[0].ref
                require(event.lock.task.type == "package" and task_id.get_name() == "swe-bench/" + self.task
                        and task_id.ref == self.task_digest and re.fullmatch("sha256:" + SHA, dataset),
                        "Task or dataset revision mismatch")
            container, image = await inspect_trial(event.trial_name + "__env")
            cwd = await docker("exec", container, "pwd", "-P")
            require(re.fullmatch(r"/(?:app|workspace|testbed)(?:/[a-zA-Z0-9_.-]+)*", cwd),
                    "Unsupported workspace outside /app, /workspace or /testbed")
            head = await docker("exec", container, "sh", "-ec",
                                'if test -d .git; then git -c safe.directory="$PWD" rev-parse HEAD; fi') or None
            if self.spec.dataset == SWE:
                require(head, "Missing Git checkout")
            pinned = PINNED_CHECKOUTS.get((self.spec.dataset, self.task))
            if pinned:
                require((cwd, head) == pinned, "Unexpected checkout")
            identity = (dataset, event.result.task_checksum, image, cwd, head)
            self.fingerprint = self.fingerprint or identity
            require(container not in self.containers and identity == self.fingerprint,
                    "Repeated task container or inconsistent inputs")
            self.containers.add(container)
            if stage == LIVE:
                require([stage for stage, _, _ in self.rows] == ["nop", "oracle", OFFLINE, CANCEL] and upstream
                        and upstream.model == self.spec.model,
                        "Missing prerequisite evidence or host credential")
                LazyGoalAgent.live_grant = (container, upstream)

        async def collect(event: TrialHookEvent):
            results.append(event.result)

        job.on_agent_started(check)
        job.on_trial_ended(collect)
        try:
            await job.run()
        finally:
            LazyGoalAgent.live_grant = None
        require(len(results) == 1 and len(self.containers) == len(self.rows) + 1,
                "Incomplete trial or isolation evidence")
        result = results[0]
        verdict, facts = summarize(stage, result, self.spec.model)
        if result.reward_valid and result.verifier_result is not None and result.verifier_result.rewards:
            self.scores[stage] = result.verifier_result.rewards.get("reward")
        if facts:
            require(facts["archiveSha256"] == self.artifact.digest and facts["image"] == self.fingerprint[2],
                    "Run artifact or image changed")
        if stage == LIVE:
            self.reward = result.verifier_result.rewards["reward"]
        self.rows.append((stage, verdict, facts))

    def stage_report(self, stage: str, verdict: str, facts) -> str:
        esc = html.escape
        out = [f'<li data-stage="{esc(stage)}"><strong>{esc(LABELS[stage])}：{esc(verdict)}</strong>']
        if facts:
            usage = (facts.get("usage") or {}).get("coverage", "未知")
            effort = facts.get("requestedEffort") or facts["reasoningEffort"]
            details = html.escape(f"{facts['model']} · {effort} · {facts['status']} · "
                                  f"{facts['steps']} 步 · 工具 {facts['toolCalls']} 次 · "
                                  f"{facts['elapsedMs'] / 1000:.1f} 秒 · 用量覆盖 {usage}")
            out.append(f"<br><small>{details}</small>")
        else:
            out.append("")
        if facts:
            out.append(f'<div class="field">CLI 终态：{esc(str(facts.get("status", "未知")))}'
                       f'（Run {esc(str(facts.get("runStatus", "未知")))}，原因 {esc(str(facts.get("reason", "未知")))}）</div>')
        else:
            out.append('<div class="field">CLI 终态：不适用（对照阶段）</div>')
        if facts and facts.get("status") == "environment_error":
            out.append(f'<div class="field">环境异常：{esc(str(facts.get("reason", "environment_error")))}</div>')
        else:
            out.append('<div class="field">环境异常：无</div>')
        if stage in self.scores:
            score = self.scores[stage]
            out.append(f'<div class="field">验证器得分：{esc("无有效得分" if score is None else f"{score:g}")}</div>')
        else:
            out.append('<div class="field">验证器得分：未运行 · 不计分</div>')
        if facts is None:
            out.append('<div class="field">诊断明细：不适用（对照阶段）</div></li>')
            return "".join(out)
        adapter = model_adapter_evidence(facts.get("modelAdapter"))
        if adapter is None:
            adapter_summary = "未知（缺少有效适配器记录）"
        else:
            failures = [f'#{row["attempt"]} {row["code"]}' for row in adapter["failures"]]
            if adapter["omittedFailures"]:
                failures.append(f'另有 {adapter["omittedFailures"]} 条未保留')
            unresolved = adapter["attempts"] - adapter["completed"] - len(adapter["failures"]) - adapter["omittedFailures"]
            if unresolved:
                failures.append(f"{unresolved} 次尝试终态未知")
            adapter_summary = "；".join(failures) if failures else "未记录失败"
        out.append(f'<div class="field">模型适配器异常（CLI 本地尝试序号）：{esc(adapter_summary)}</div>')
        response_count = adapter["completed"] if adapter is not None else "未知"
        decisions = facts.get("decisionEvidence")
        if (isinstance(decisions, dict) and set(decisions) == {"committed", "repairFeedback"}
                and all(type(count) is int and 0 <= count < 2 ** 53 for count in decisions.values())):
            decision_text = f'已提交决策 {decisions["committed"]} · 纠错反馈 {decisions["repairFeedback"]}'
        else:
            decision_text = "决策证据未知"
        out.append(f'<div class="field">完整模型响应 {response_count} · {decision_text}</div>')
        if adapter is not None:
            failed_usage = [row["usage"] for row in adapter["failures"] if "usage" in row]
            unknown = len(adapter["failures"]) + adapter["omittedFailures"] - len(failed_usage)
            if failed_usage or unknown:
                usage_text = f"实报 {len(failed_usage)} 次" + (
                    f' · 输入 {sum(row["inputTokens"] for row in failed_usage)}'
                    f' · 输出 {sum(row["outputTokens"] for row in failed_usage)}' if failed_usage else ""
                )
                out.append(f'<div class="field">失败响应单列用量：{usage_text} · 未知 {unknown} 次'
                           '（不并入完整响应用量）</div>')
        files = _diagnostic_files(self, stage, facts)
        model_status, model_reason, model_rows = files["model-calls.jsonl"]
        context_status, context_reason, context_rows = files["context.jsonl"]
        tool_status, tool_reason, tool_rows = files["tool-calls.jsonl"]
        if model_status == "ok":
            anomalies = [f'{row["callId"]}:{row["outcome"]}' + ("+gap" if row["gap"] else "")
                         for row in model_rows
                         if row["outcome"] != "completed" or row["gap"]
                         or row["usageSource"] in ("estimated", "unavailable", None)]
            out.append(f'<div class="field">模型调用异常：{esc("；".join(anomalies) if anomalies else "无")}</div>')
        else:
            out.append(f'<div class="field">模型调用异常：无法判定（model-calls.jsonl 缺口：{esc(model_reason)}）</div>')
        if tool_status == "ok":
            anomalies = [f'{row["actionId"]}:{row["outcome"]}（序号 {row["sequenceStart"]}–{row["sequenceEnd"]}'
                         + (f'，{row["errorCode"]}' if row["errorCode"] else "") + "）"
                         for row in tool_rows if row["outcome"] != "success" or row["errorCode"] is not None]
            out.append(f'<div class="field">工具错误：{esc("；".join(anomalies) if anomalies else "无")}</div>')
        else:
            out.append(f'<div class="field">工具错误：无法判定（tool-calls.jsonl 缺口：{esc(tool_reason)}）</div>')
        if model_status != "ok":
            out.append(f'<div class="gap">逐调用用量明细（model-calls.jsonl）：缺口（{esc(model_reason)}），不视为无调用</div>')
        else:
            usage = facts.get("usage")
            bits = [f"调用 {len(model_rows)} 次"]
            if isinstance(usage, dict):
                bits.extend([
                    f"用量覆盖 {usage.get('coverage')}", f"实报调用 {usage.get('reportedCalls')}",
                    f"缺失调用 {usage.get('missingCalls')}", f"输入 {usage.get('inputTokens')}",
                    f"缓存输入 {usage.get('cachedInputTokens')}", f"输出 {usage.get('outputTokens')}",
                    f"缓存样本 {usage.get('cacheMeasuredCalls')}",
                ])
            out.append(f'<div class="field">逐调用用量：{esc(" · ".join(bits))}</div>')
            out.append(_model_table(model_rows))
        if context_status != "ok":
            out.append(f'<div class="gap">上下文估算明细（context.jsonl）：缺口（{esc(context_reason)}），不视为无增长</div>')
        else:
            out.append(f'<div class="field">上下文估算：调用 {len(context_rows)} 次</div>')
            out.append(_context_table(context_rows))
        if tool_status != "ok":
            out.append(f'<div class="gap">工具执行明细（tool-calls.jsonl）：缺口（{esc(tool_reason)}），不视为无工具调用</div>')
        else:
            durations = [row["durationMs"] for row in tool_rows if row["durationMs"] is not None]
            unknown = sum(1 for row in tool_rows if row["durationMs"] is None)
            summary = f"工具动作 {len(tool_rows)} 次 · 已知耗时合计 {sum(durations)} 毫秒"
            if unknown:
                summary += f"（{unknown} 次耗时未知）"
            out.append(f'<div class="field">工具执行：{esc(summary)}</div>')
            out.append(_tool_table(tool_rows))
        out.append("</li>")
        return "".join(out)

    def report(self, live: bool):
        rows = [self.stage_report(stage, verdict, facts) for stage, verdict, facts in self.rows]
        if not live or all(stage != LIVE for stage, _, _ in self.rows):
            rows.append("<li>正式尝试：未运行 · 不计分</li>")
        metadata = [f"Harbor {version('harbor')} · 宿主适配器契约 {HOST_ADAPTER_CONTRACT}",
                    "运行包 " + self.artifact.manifest["commit"], "产物 " + self.artifact.digest, "题目 " + self.task_digest]
        agent = self.artifact.manifest.get("headlessAgent")
        if agent:
            metadata.append(f"Agent {agent['id']} · Prompt {agent['promptSha256']}")
        else:
            metadata.append("旧运行包未记录 Agent 定义证据")
        if self.fingerprint:
            metadata.extend(["数据集 " + self.fingerprint[0], "镜像 " + self.fingerprint[2]])
        page = ('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                '<meta name="viewport" content="width=device-width,initial-scale=1">'
                '<title>LazyGoal · Harbor 单题验收</title>'
                '<style>body{font:16px/1.6 system-ui;max-width:72rem;margin:5% auto;padding:0 1rem;color:#20333f}'
                'li{padding:.65rem 0;border-bottom:1px solid #eee}small{color:#536476;overflow-wrap:anywhere}'
                '.field{margin:.25rem 0;overflow-wrap:anywhere}.gap{color:#8a2c2c;margin:.25rem 0}'
                'table{border-collapse:collapse;margin:.5rem 0;max-width:100%}'
                'caption{text-align:left;font-weight:600;padding:.2rem 0}'
                'th,td{border:1px solid #d8dee4;padding:.2rem .4rem;font-size:.82rem;overflow-wrap:anywhere}'
                'tr.anomaly{background:#fff4e5}tr.incomparable{color:#6b7280}</style>'
                '<h1>LazyGoal · Harbor 单题验收</h1>'
                f'<p>{html.escape(self.spec.dataset)} · {html.escape(self.task)}</p><ol>'
                + "".join(rows) + "</ol><small>" + "<br>".join(map(html.escape, metadata)) + "</small></html>")
        (self.output / "report.html").write_text(page, encoding="utf-8")


async def main(spec: Experiment, live: bool):
    upstream = resolve_upstream(spec) if live else None
    os.environ.pop("OPENCODE_GO_API_KEY", None)
    local_docker()
    os.environ["DOCKER_HOST"] = DOCKER_HOST
    os.environ["DOCKER_DEFAULT_PLATFORM"] = "linux/amd64"
    require(await docker("version", "--format", "{{.Server.Os}}/{{.Server.Arch}}") in ("linux/amd64", "linux/arm64"),
            "Local Linux Docker engine required")
    await docker("compose", "version")
    storage = Storage.load()
    directory = (terminal_directory(storage, spec.tasks) if spec.dataset == TB
                 else storage.cache() / "datasets/swe-bench-verified")
    artifact = Artifact.load(*storage.artifact())
    output = storage.reports() / uuid4().hex
    require(not output.resolve().is_relative_to(BASE.parents[1]), "Reports must stay outside the repository")
    output.mkdir(parents=True, mode=0o700)
    (output / "experiment.json").write_text(spec.model_dump_json(indent=2))
    print("Results:", output, flush=True)
    summary = {}
    for task in spec.tasks:
        folder = output / task
        folder.mkdir()
        try:
            digest = await resolve_task(spec, task, directory, folder)
            acceptance = Acceptance(folder, artifact, digest, spec, task, directory)
            for stage in [*CONTROLS, OFFLINE, CANCEL] + ([LIVE] if live else []):
                print(task, stage, flush=True)
                try:
                    await acceptance.run_stage(stage, upstream if stage == LIVE else None)
                except Exception as exc:
                    detail = REQUEST_BUDGET_EXHAUSTED if isinstance(exc, ModelRouteError) and str(exc) == REQUEST_BUDGET_EXHAUSTED \
                        else type(exc).__name__
                    acceptance.rows.append((stage, f"未通过（{detail}），不计分", None))
                    raise
                finally:
                    acceptance.report(live)
            summary[task] = {"status": "scored" if live else "controls_passed",
                             "reward": acceptance.reward if live else None}
        except Exception as exc:
            label = str(exc) if isinstance(exc, LazyGoalEnvironmentError) else type(exc).__name__
            print(task, "stopped:", label, file=sys.stderr)
            summary[task] = {"status": "unscored", "reward": None, "error": label}
        (output / "summary.json").write_text(json.dumps(summary, indent=2))
    require(all(row["status"] != "unscored" for row in summary.values()), "Some trials could not be scored")


if __name__ == "__main__":
    try:
        asyncio.run(main(*parse_args()))
    except Exception as exc:
        label = str(exc) if isinstance(exc, LazyGoalEnvironmentError) else type(exc).__name__
        sys.exit("Stopped: " + label)
