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
from lazygoal_agent import LazyGoalAgent
from model_proxy import CANCEL, LIVE, OFFLINE, resolve_upstream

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

    async def run_stage(self, stage: str, upstream=None):
        workspace, checkout = self.fingerprint[3:] if self.fingerprint else (None, None)
        config = config_for(stage, self.output, self.spec, self.task, self.directory, workspace, checkout)
        job = await Job.create(config)
        require(len(job) == 1, "Expected exactly one trial")
        results = []

        async def check(event: TrialHookEvent):
            task_id = event.result.task_id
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
        verdict, facts = summarize(stage, results[0], self.spec.model)
        if facts:
            require(facts["archiveSha256"] == self.artifact.digest and facts["image"] == self.fingerprint[2],
                    "Run artifact or image changed")
        if stage == LIVE:
            self.reward = results[0].verifier_result.rewards["reward"]
        self.rows.append((stage, verdict, facts))

    def report(self, live: bool):
        rows = []
        for stage, verdict, facts in self.rows:
            details = ""
            if facts:
                usage = (facts.get("usage") or {}).get("coverage", "未知")
                effort = facts.get("requestedEffort") or facts["reasoningEffort"]
                details = html.escape(f"{facts['model']} · {effort} · {facts['status']} · "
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
                    acceptance.rows.append((stage, f"未通过（{type(exc).__name__}），不计分", None))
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
