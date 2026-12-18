"""按实验发布 Harbor Job 视图，原始 Trial 和对照记录仍由实验目录持有。"""

import json
import os
import re
import sys
from pathlib import Path
from uuid import UUID, uuid5

from harbor.metrics.mean import Mean
from harbor.models.job.config import JobConfig
from harbor.models.job.result import JobResult, JobStats
from harbor.models.trial.result import TrialResult

from experiment import Experiment
from isolated import LazyGoalEnvironmentError
from lifecycle import attempt_path, run_path, task_state, write_json


def jobs_directory(storage):
    reports = storage.reports().resolve()
    jobs = reports.parent / "viewer-jobs" if storage.project_id else reports / ".viewer-jobs"
    jobs.mkdir(mode=0o700, parents=True, exist_ok=True)
    return jobs


def job_name(root, stage, spec):
    label = re.sub(r"[^A-Za-z0-9_.-]+", "-", f"{spec.dataset}-{spec.model}").strip("-.")
    label = label[:96].strip("-.") or "experiment"
    return f"{label}-{root.name}-{stage}"


def experiment_view(root):
    spec = Experiment.model_validate_json((root / "experiment.json").read_bytes())
    plan_file = root / "plan.json"
    if plan_file.exists():
        rows = {task: task_state(root, task) for task in spec.tasks}
        live = json.loads(plan_file.read_text())["live"]
    else:
        summary = json.loads((root / "summary.json").read_text())
        rows = {task: summary[task] for task in spec.tasks if task in summary}
        live = any((root / task / "live").exists() for task in rows)
    return spec, rows, live


def publish_experiment(root, jobs):
    spec, rows, live = experiment_view(root)
    return publish(root, rows, jobs, "live" if live else "offline", spec)


def publish_all(storage, jobs):
    reports = storage.reports().resolve()
    if not reports.is_dir():
        return
    for root in reports.iterdir():
        if not root.is_dir() or root.is_symlink() or len(root.name) != 32:
            continue
        try:
            publish_experiment(root, jobs)
        except (OSError, ValueError, KeyError, LazyGoalEnvironmentError) as exc:
            print(f"Could not load {root.name}: {type(exc).__name__}", file=sys.stderr)


def link_trial(source, target):
    # Viewer 按真实路径检查目录边界。只链接已结算的普通文件，跳过容器产出的符号链接。
    for path in source.rglob("*"):
        if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(source.resolve()):
            continue
        destination = target / path.relative_to(source)
        destination.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        if not destination.exists():
            os.link(path, destination)


def publish(root: Path, rows, jobs: Path, stage="live", spec=None):
    spec = spec or Experiment.model_validate_json((root / "experiment.json").read_bytes())
    name = job_name(root, stage, spec)
    target = jobs / name
    trials = []
    configs = []
    for task, row in rows.items():
        if stage == "live" and row["status"] != "scored":
            continue
        if stage != "live" and row["status"] != "controls_passed":
            continue
        origin = root
        attempt = row.get("attempt", 1)
        if stage in row.get("cached", {}):
            origin = run_path(root.parent, row["cached"][stage])
            attempt = row.get("sourceAttempts", {}).get(stage, 1)
        folder = attempt_path(origin, task, attempt) / stage
        if not folder.is_dir() or not folder.resolve().is_relative_to(origin.resolve()):
            continue
        for source in folder.glob("*/result.json"):
            if source.is_symlink() or source.parent.is_symlink():
                continue
            trial = TrialResult.model_validate_json(source.read_bytes())
            if trial.trial_name != source.parent.name:
                raise ValueError("Trial directory mismatch")
            if stage == "live" and (not trial.reward_valid or trial.verifier_result is None
                                    or trial.verifier_result.rewards.get("reward") != row["reward"]):
                raise ValueError("Trial reward mismatch")
            configs.append(JobConfig.model_validate_json((folder / "config.json").read_bytes()))
            trials.append(trial)
            link_trial(source.parent, target / source.parent.name)
    if not trials:
        return None
    stats = JobStats.from_trial_results(trials, n_total_trials=len(trials))
    if stage == "live":
        for group in stats.evals.values():
            rewards = [{"reward": score} for score, names in group.reward_stats["reward"].items()
                       for _ in names]
            if rewards:
                group.metrics = [Mean().compute(rewards)]
    job_id = UUID(root.name) if stage == "live" else uuid5(UUID(root.name), stage)
    result = JobResult(id=job_id, started_at=min(t.started_at for t in trials),
                       finished_at=max(t.finished_at for t in trials), n_total_trials=len(trials), stats=stats)
    config = configs[0].model_dump(mode="json")
    config.update(job_name=name, jobs_dir=str(jobs),
                  tasks=[t.model_dump(mode="json") for c in configs for t in c.tasks],
                  datasets=[d.model_dump(mode="json") for c in configs for d in c.datasets])
    write_json(target / "config.json", config)
    write_json(target / "result.json", result.model_dump(mode="json"))
    return name
