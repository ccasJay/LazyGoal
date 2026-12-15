"""解析宿主存储位置、非敏感评测参数和固定版本的题目目录。"""

import argparse
import os
import subprocess
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID

import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from isolated import BASE, PACKAGE, SHA, LazyGoalEnvironmentError, require

TB = "terminal-bench@2.0"
SWE = "swe-bench-verified@2"
TB_COMMIT = "2fd12b88aafdd04a52c298e3940bcb189f9766d6"
PRESETS = {TB: "terminal-bench-small.yaml", SWE: "swe-bench-verified.yaml"}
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


class Experiment(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    dataset: Literal["terminal-bench@2.0", "swe-bench-verified@2"]
    tasks: list[TaskName] = Field(min_length=1)
    provider: str | None = Field(default=None, min_length=1)
    model: str = Field(pattern=r"^[a-zA-Z0-9_][a-zA-Z0-9_./:+-]{0,190}$")
    reasoning_effort: Literal["low", "medium", "high", "xhigh", "max"] | None = None
    max_steps: int = Field(default=24, ge=1, le=24)
    timeout: int = Field(default=300, ge=1, le=300)
    max_requests: int = Field(default=24, ge=1, le=24)
    max_output_tokens: int = Field(default=4096, ge=1, le=4096)


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Run isolated Harbor tasks serially", allow_abbrev=False)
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
    require(len({name.casefold() for name in spec.tasks}) == len(spec.tasks), "Duplicate task selection")
    require(spec.model not in ("offline", "offline-cancel"), "Reserved model name")
    return spec, live


def terminal_directory(storage, tasks):
    root = storage.cache() / "datasets" / "terminal-bench" / TB_COMMIT
    require((root / ".git").is_dir(), f"Missing Terminal-Bench checkout: {root}")

    def git(*args):
        return subprocess.check_output(["git", "-C", root, *args], text=True).strip()

    require(git("rev-parse", "HEAD") == TB_COMMIT, "Unexpected Terminal-Bench revision")
    for task in tasks:
        require((root / task / "task.toml").is_file() and not (root / task).is_symlink(),
                f"Unknown Terminal-Bench task: {task}")
        require(not git("status", "--porcelain", "--ignored", "--", task), f"Modified task: {task}")
    return root
