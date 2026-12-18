"""实验目录、互斥锁及已验证的对照记录。"""

import fcntl
import hashlib
import json
import os
import platform
import re
import tomllib
from contextlib import contextmanager
from importlib.metadata import version
from uuid import uuid4

from experiment import SWE, TB4, TB_COMMITS
from isolated import BASE, SHA, LazyGoalEnvironmentError, docker, require


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = path.with_name("." + uuid4().hex)
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


@contextmanager
def lock_run(root):
    with (root / ".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise LazyGoalEnvironmentError("Experiment already running") from None
        yield


def is_locked(root):
    try:
        with lock_run(root):
            return False
    except LazyGoalEnvironmentError:
        return True


def run_path(reports, run_id):
    require(re.fullmatch(r"[a-f0-9]{32}", run_id), "Invalid experiment ID")
    path = reports / run_id
    require(not path.is_symlink(), "Invalid experiment directory")
    return path


def task_state(root, task):
    path = root / task / "state.json"
    if not path.exists():
        return {"status": "pending", "reward": None}
    state = json.loads(path.read_text())
    require(state["status"] in ("running", "scored", "controls_passed", "unscored")
            and (state["reward"] in (0, 1) if state["status"] == "scored" else state["reward"] is None),
            "Invalid task checkpoint")
    return state


def attempt_path(root, task, number):
    require(type(number) is int and number > 0, "Invalid attempt")
    folder = root / task
    return folder if number == 1 else folder / "attempts" / str(number)


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


async def control_inputs(spec, task, directory, folder, task_digest):
    if spec.dataset == SWE:
        definition_path = directory / "swe-bench" / task / task_digest.removeprefix("sha256:") / "task.toml"
        if not definition_path.exists():
            return None
        image = tomllib.loads(definition_path.read_text())["environment"].get("docker_image")
        compose = ""
    else:
        definition_path = directory / task / "task.toml"
        compose = (folder / "image.yaml").read_text()
        image = re.search(r"(?m)^\s*image: (\S+)", compose)[1]
    verifier = tomllib.loads(definition_path.read_text()).get("verifier", {}).get("environment", {})
    verifier_image = verifier.get("docker_image")
    if not image or (spec.dataset == TB4 and not verifier_image):
        return None
    ids = []
    for tag in [image] + ([verifier_image] if verifier_image else []):
        try:
            value = await docker("image", "inspect", "--format", "{{.Id}}", tag)
        except LazyGoalEnvironmentError:
            return None
        require(re.fullmatch("sha256:" + SHA, value), "Invalid image identity")
        ids.append(value)
    files = ["run.py", "isolated.py", "lifecycle.py", "configs/isolated.yaml", "configs/verified.yaml"]
    return dict(dataset=spec.dataset, revision=TB_COMMITS.get(spec.dataset), task=task, digest=task_digest,
                images=ids, compose=compose, host=[platform.system(), platform.machine()],
                harbor=version("harbor"), rules=[digest((BASE / name).read_text()) for name in files])


def control_path(reports, inputs, stage, archive):
    key = dict(inputs, stage=stage)
    if stage in ("offline", "offline-cancel"):
        key["archive"] = archive
        key["adapter"] = [digest((BASE / f).read_text()) for f in
                          ("lazygoal_agent.py", "model_proxy.py", "relay.mjs", "atif.py", "diagnostics.py")]
    return reports / ".controls" / (digest(key) + ".json")


def result_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def cached_control(path, inputs, stage, identity):
    try:
        row = json.loads(path.read_text())
        fingerprint = row["fingerprint"]
        if (row["key"] != path.stem or row["stage"] != stage or len(fingerprint) != 5
                or fingerprint[2] != inputs["images"][0] or (identity and fingerprint != list(identity))
                or not re.fullmatch(r"[a-f0-9]{32}", row["source"])
                or not re.fullmatch(r"/(?:app|testbed|workspace)(?:/[A-Za-z0-9_.-]+)*", fingerprint[3])):
            return None
        root = run_path(path.parent.parent, row["source"])
        folder = attempt_path(root, inputs["task"], row["attempt"]) / stage
        trial = row["trial"]
        if not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]*", trial):
            return None
        result = folder / trial / "result.json"
        if not result.resolve().is_relative_to(root.resolve()) or result_hash(result) != row["result_sha256"]:
            return None
        return row
    except (OSError, ValueError, KeyError, TypeError, IndexError, LazyGoalEnvironmentError):
        return None
