"""解析宿主存储位置、非敏感评测参数和固定版本的题目目录。"""

import argparse
import os
import subprocess
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID

import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from isolated import BASE, PACKAGE, SHA, LazyGoalEnvironmentError, require

TB = "terminal-bench@2.0"
TB4 = "terminal-bench@4.1.0"
TERMINAL_BENCH = (TB, TB4)
SWE = "swe-bench-verified@2"
TB_COMMITS = {
    TB: "2fd12b88aafdd04a52c298e3940bcb189f9766d6",
    TB4: "4070d6cef56a7d20cb5dc98d5e10ada88a6b9440",
}
TB_ROOT = {TB: "", TB4: "tasks"}
TB_COMMIT = TB_COMMITS[TB]
PRESETS = {TB: "terminal-bench-small.yaml", TB4: "terminal-bench-4.1.0.yaml", SWE: "swe-bench-verified.yaml"}
TaskName = Annotated[str, Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$")]


def home():
    path = Path(os.getenv("LAZYGOAL_HOME", Path.home() / ".lazygoal"))
    require(path.is_absolute(), "LAZYGOAL_HOME must be absolute")
    return path


def read_yaml(path):
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, yaml.YAMLError):
        raise LazyGoalEnvironmentError(f"Cannot read configuration: {path}") from None
    require(isinstance(data, dict), f"Expected a YAML mapping: {path}")
    return data


class Storage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data_root: Path = Field(default_factory=lambda: home() / "cache")
    artifact_sha256: str | None = Field(default=None, pattern=f"^{SHA}$")
    project_id: UUID | None = None

    @classmethod
    def load(cls):
        config = home() / "harbor.yaml"
        try:
            return cls.model_validate(read_yaml(config) if config.exists() else {})
        except ValidationError as error:
            field = error.errors()[0]
            raise LazyGoalEnvironmentError(f"Invalid {config} field {field['loc']}: {field['msg']}") from None

    def cache(self):
        root = self.data_root
        require(root.is_absolute() and ".." not in root.parts, "Expected an absolute data_root")
        if root.parts[1:2] == ("Volumes",):
            require(len(root.parts) >= 4 and Path(*root.parts[:3]).is_mount(),
                    "External benchmark volume is not mounted")
        directory = root / "benchmarks"
        require(not directory.resolve().is_relative_to(BASE.parents[1]), "Keep data_root outside the repository")
        return directory

    def artifact(self):
        sha = os.getenv("LAZYGOAL_HEADLESS_SHA256")
        if sha:
            return PACKAGE, sha
        require(self.artifact_sha256, "Configure artifact_sha256 or LAZYGOAL_HEADLESS_SHA256")
        return self.cache() / "artifacts" / self.artifact_sha256 / "headless.tar.gz", self.artifact_sha256

    def reports(self):
        if self.project_id is None:
            return Path.home() / ".local/state/lazygoal-harbor"
        project = home() / "projects" / str(self.project_id)
        require((project / "project.json").is_file(), "Missing benchmark project")
        return project / "benchmarks/harbor/runs"


MAX_STEPS = 128
MAX_TIMEOUT_SECONDS = 900
MAX_REQUESTS = 48
MAX_OUTPUT = 16384


class Experiment(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    dataset: Literal["terminal-bench@2.0", "terminal-bench@4.1.0", "swe-bench-verified@2"]
    tasks: list[TaskName] = Field(min_length=1)
    provider: str | None = Field(default=None, min_length=1)
    model: str = Field(pattern=r"^[a-zA-Z0-9_][a-zA-Z0-9_./:+-]{0,190}$")
    reasoning_effort: Literal["low", "medium", "high", "xhigh", "max"] | None = None
    max_steps: int = Field(default=24, ge=1, le=MAX_STEPS)
    timeout: int = Field(default=300, ge=1, le=MAX_TIMEOUT_SECONDS)
    max_requests: int = Field(default=24, ge=1, le=MAX_REQUESTS)
    max_output_tokens: int = Field(default=4096, ge=1, le=MAX_OUTPUT)

    @model_validator(mode="after")
    def check_selection(self):
        if len({task.casefold() for task in self.tasks}) != len(self.tasks):
            raise LazyGoalEnvironmentError("Duplicate task selection")
        if self.model in ("offline", "offline-cancel"):
            raise LazyGoalEnvironmentError("Reserved model name")
        return self


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Run isolated Harbor tasks. Scheduling: --parallel {1,2}, --resume ID, --refresh-controls", allow_abbrev=False)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--config", type=Path)
    source.add_argument("--dataset", choices=PRESETS)
    parser.add_argument("--task", dest="tasks", action="append", help="Repeat for multiple tasks")
    parser.add_argument("--provider", help="Connection name in settings.json")
    parser.add_argument("--model")
    parser.add_argument("--reasoning-effort", help="Use 'default' to omit the effort override")
    for option in ("max-steps", "timeout", "max-requests", "max-output-tokens"):
        parser.add_argument("--" + option, type=int)
    parser.add_argument("--live", action="store_true", help="Authorize one live trial per listed task")
    args = vars(parser.parse_args(argv))
    live = args.pop("live")
    dataset = args.pop("dataset") or SWE
    config = args.pop("config") or BASE / "configs" / PRESETS[dataset]
    raw = read_yaml(config)
    raw.update({k: v for k, v in args.items() if v is not None})
    if raw.get("reasoning_effort") == "default":
        raw["reasoning_effort"] = None
    try:
        spec = Experiment.model_validate(raw)
    except ValidationError as error:
        field = error.errors()[0]
        parser.error(f"{field['loc']}: {field['msg']}")
    return spec, live


def terminal_directory(storage, tasks, dataset=TB):
    commit = TB_COMMITS.get(dataset)
    require(commit is not None, "Unknown Terminal-Bench dataset")
    root = storage.cache() / "datasets" / "terminal-bench" / commit
    require((root / ".git").is_dir(), f"Missing Terminal-Bench checkout: {root}")

    def git(*args):
        return subprocess.check_output(["git", "-C", root, *args], text=True).strip()

    require(git("rev-parse", "HEAD") == commit, "Unexpected Terminal-Bench revision")
    prefix = TB_ROOT[dataset]
    tasks_root = root / prefix if prefix else root
    for task in tasks:
        require((tasks_root / task / "task.toml").is_file() and not (tasks_root / task).is_symlink(),
                f"Unknown Terminal-Bench task: {task}")
        relative = f"{prefix}/{task}" if prefix else task
        require(not git("status", "--porcelain", "--ignored", "--", relative), f"Modified task: {task}")
    return tasks_root
