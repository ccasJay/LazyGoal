"""本机 Docker 单题入口。默认只校验官方评分及离线接线。"""

import argparse
import asyncio
import html
import os
import re
import sys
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
from harbor.trial.hooks import TrialHookEvent

from isolated import BASE, DOCKER_HOST, PACKAGE, SHA, Artifact, LazyGoalEnvironmentError, docker, inspect_trial, local_docker, require
from lazygoal_agent import LazyGoalAgent
from model_proxy import CANCEL, LIVE, OFFLINE

CONTROLS = {"nop": 0, "oracle": 1}
LABELS = {"nop": "空操作", "oracle": "官方参考解", OFFLINE: "离线接线", CANCEL: "超时清理", LIVE: "正式尝试"}


def config_for(stage: str, output: Path) -> JobConfig:
    raw = yaml.safe_load((BASE / "configs/verified.yaml").read_text(encoding="utf-8"))
    raw["environment"]["extra_docker_compose"] = [str(BASE / "configs/isolated.yaml")]
    require(stage in LABELS and raw["n_samples"] == raw["n_concurrent_trials"] == 1
            and raw["retry"]["max_retries"] == 0 and len(raw["agents"]) == len(raw["datasets"]) == 1
            and len(raw["datasets"][0]["task_names"]) == 1 and raw["datasets"][0]["ref"] == "2"
            and not raw["environment"]["mounts"] and not raw["environment"]["kwargs"]["auto_mounting"],
            "Expected the pinned single-trial configuration")
    if stage in CONTROLS:
        raw["agents"] = [{"name": stage}]
    else:
        raw["agents"][0]["model_name"] = stage
        if stage == CANCEL:
            raw["agents"][0]["kwargs"]["timeout_ms"] = 7000
    return JobConfig.model_validate({**raw, "job_name": stage, "jobs_dir": output, "quiet": True})


async def resolve_task(config: JobConfig) -> str:
    org, name = config.datasets[0].task_names[0].split("/")
    resolved = await task_version(create_client(), organization=org, name=name, ref="2")
    require(resolved is not None and not resolved.yanked_at, "Task revision 2 is unavailable")
    return format_content_hash(resolved.content_hash)


def summarize(stage, result):
    error = result.exception_info.exception_type if result.exception_info else None
    rewards = result.verifier_result.rewards if result.verifier_result else {}
    score = (rewards or {}).get("reward") if result.reward_valid else None
    facts = (result.agent_result.metadata or {}).get("lazygoal", {}) if result.agent_result else {}
    if stage in CONTROLS:
        require(error is None and score == CONTROLS[stage], "Unexpected control result")
        return f"有效得分 {score:g}", None
    require(facts.get("model") == stage, "Missing Agent evidence")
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


class Acceptance:
    def __init__(self, output: Path, artifact: Artifact, task_digest: str):
        self.output = output
        self.artifact = artifact
        self.task_digest = task_digest
        self.fingerprint = None
        self.containers = set()
        self.rows = []

    async def run_stage(self, stage: str, key: str | None = None):
        config = config_for(stage, self.output)
        settings = config_for(OFFLINE, self.output).agents[0].kwargs
        job = await Job.create(config)
        require(len(job) == 1, "Expected exactly one trial")
        results = []

        async def check(event: TrialHookEvent):
            task = event.result.task_id
            dataset = config.datasets[0]
            require(event.lock.task.type == "package" and task.get_name() == dataset.task_names[0]
                    and task.ref == self.task_digest == event.lock.task.digest
                    and re.fullmatch("sha256:" + SHA, dataset.ref), "Task or dataset revision mismatch")
            container, image = await inspect_trial(event.trial_name + "__env")
            cwd = await docker("exec", container, "pwd", "-P")
            require(cwd == settings["workspace"], "Unexpected image working directory")
            checkout = await docker("exec", container, "git", "-c", f"safe.directory={cwd}", "rev-parse", "HEAD")
            require(checkout == settings["checkout"], "Unexpected checkout")
            identity = (dataset.ref, event.result.task_checksum, image, checkout)
            self.fingerprint = self.fingerprint or identity
            require(container not in self.containers and identity == self.fingerprint,
                    "Repeated task container or inconsistent inputs")
            self.containers.add(container)
            if stage == LIVE:
                require([stage for stage, _, _ in self.rows] == ["nop", "oracle", OFFLINE, CANCEL] and key,
                        "Missing prerequisite evidence or host credential")
                LazyGoalAgent.live_grant = (container, key)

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
        verdict, facts = summarize(stage, results[0])
        if facts:
            require(facts["archiveSha256"] == self.artifact.digest and facts["image"] == self.fingerprint[2],
                    "Run artifact or image changed")
        self.rows.append((stage, verdict, facts))

    def report(self, live: bool):
        rows = []
        for stage, verdict, facts in self.rows:
            details = ""
            if facts:
                usage = (facts.get("usage") or {}).get("coverage", "未知")
                details = html.escape(f"{facts['model']} · {facts['reasoningEffort']} · {facts['status']} · "
                                      f"{facts['steps']} 步 · 工具 {facts['toolCalls']} 次 · "
                                      f"{facts['elapsedMs'] / 1000:.1f} 秒 · 用量覆盖 {usage}")
            rows.append(f"<li>{LABELS[stage]}：{html.escape(verdict)}<br><small>{details}</small></li>")
        if not live or all(stage != LIVE for stage, _, _ in self.rows):
            rows.append("<li>正式尝试：未运行 · 不计分</li>")
        metadata = [f"Harbor {version('harbor')}", "LazyGoal " + self.artifact.manifest["commit"],
                    "产物 " + self.artifact.digest, "题目 " + self.task_digest]
        if self.fingerprint:
            metadata.extend(["数据集 " + self.fingerprint[0], "镜像 " + self.fingerprint[2]])
        page = ('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                '<meta name="viewport" content="width=device-width,initial-scale=1">'
                '<title>LazyGoal · Harbor 单题验收</title>'
                '<style>body{font:16px/1.6 system-ui;max-width:52rem;margin:5% auto;padding:0 1rem;color:#20333f}'
                'li{padding:.65rem 0;border-bottom:1px solid #eee}small{color:#536476;overflow-wrap:anywhere}</style>'
                '<h1>LazyGoal · Harbor 单题验收</h1><p>SWE-bench Verified @2 · psf__requests-1142 @2</p><ol>'
                + "".join(rows) + "</ol><small>" + "<br>".join(map(html.escape, metadata)) + "</small></html>")
        (self.output / "report.html").write_text(page, encoding="utf-8")


async def main(live: bool):
    # 模型凭据只在宿主进程中有效，不参与 Docker 或 Harbor 配置以及 CLI 子进程的环境继承。
    key = os.environ.pop("OPENCODE_GO_API_KEY", None)
    local_docker()
    os.environ["DOCKER_HOST"] = DOCKER_HOST
    require(await docker("version", "--format", "{{.Server.Os}}/{{.Server.Arch}}") == "linux/amd64",
            "Local Linux amd64 Docker engine required")
    await docker("compose", "version")
    artifact = Artifact.load(PACKAGE, os.getenv("LAZYGOAL_HEADLESS_SHA256", ""))
    require(not live or key, "Missing host model credential")
    output = Path.home() / ".local/state/lazygoal-harbor" / uuid4().hex
    require(not output.resolve().is_relative_to(BASE.parents[1]), "Reports must stay outside the repository")
    digest = await resolve_task(config_for(OFFLINE, output))
    output.mkdir(parents=True, mode=0o700)
    acceptance = Acceptance(output, artifact, digest)
    print(f"HTML: {output / 'report.html'}", flush=True)
    for stage in [*CONTROLS, OFFLINE, CANCEL] + ([LIVE] if live else []):
        try:
            await acceptance.run_stage(stage, key if stage == LIVE else None)
        except Exception as exc:
            acceptance.rows.append((stage, f"未通过（{type(exc).__name__}），不计分", None))
            raise
        finally:
            acceptance.report(live)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="LazyGoal / Harbor single-task acceptance", allow_abbrev=False)
    parser.add_argument("--live", action="store_true", help="Allow one hy4-flash trial after all controls pass")
    try:
        asyncio.run(main(parser.parse_args().live))
    except Exception as exc:
        # 第三方异常可能包含模型载荷和凭据，输出受控诊断。
        label = str(exc) if isinstance(exc, LazyGoalEnvironmentError) else type(exc).__name__
        sys.exit("Stopped without a score: " + label)
