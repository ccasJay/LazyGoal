"""受限 Docker 后端和可信 Linux 运行包。只读取隔离元数据，不读取容器环境。"""

import asyncio
import hashlib
import json
import os
import platform
import re
import shutil
import tarfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from harbor.environments.docker.docker import _sanitize_docker_compose_project_name

BASE = Path(__file__).resolve().parent
PACKAGE = BASE.parents[1] / "apps/goal-server/build/headless.tar.gz"
SHA = r"[0-9a-f]{64}"
DOCKER_HOST = "unix:///var/run/docker.sock"
HEADLESS_TOOL_IDS = (
    "list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file",
    "apply_patch", "bash", "git_status", "git_diff", "git_log", "git_show",
)


class LazyGoalEnvironmentError(RuntimeError):
    """隔离、配置或结算证据不足，不能当作答案错误。"""


def require(ok, message: str):
    if not ok:
        raise LazyGoalEnvironmentError(message)


@dataclass(frozen=True)
class Artifact:
    path: Path
    digest: str
    list_digest: str
    manifest: dict

    @classmethod
    def load(cls, path: Path, digest: str):
        require(re.fullmatch(SHA, digest), "Provide a trusted artifact SHA-256")
        with path.open("rb") as stream:
            require(hashlib.file_digest(stream, "sha256").hexdigest() == digest, "Artifact checksum mismatch")
            stream.seek(0)
            with tarfile.open(mode="r:gz", fileobj=stream) as archive:
                files = set()
                for member in archive:
                    name = PurePosixPath(member.name)
                    require(not name.is_absolute() and ".." not in name.parts
                            and (member.isfile() or member.isdir()) and not member.mode & 0o6000
                            and name not in files, "Unsafe artifact member")
                    files.add(name)
                manifest = json.load(archive.extractfile("./manifest.json"))
                checks = archive.extractfile("./SHA256SUMS").read()
        required = {"commit", "lockSha256", "node", "arch", "platform"}
        require(isinstance(manifest, dict) and set(manifest) in (required, required | {"headlessAgent"})
                and manifest["platform"] == "linux" and manifest["arch"] == "x64"
                and manifest["node"] == "v24.24.0"
                and re.fullmatch(r"[a-f0-9]{40}", manifest["commit"])
                and re.fullmatch(SHA, manifest["lockSha256"]), "Unsupported artifact")
        if "headlessAgent" in manifest:
            agent = manifest["headlessAgent"]
            require(isinstance(agent, dict) and set(agent) == {"id", "promptSha256", "toolIds"}
                    and agent["id"] == "default" and isinstance(agent["promptSha256"], str)
                    and re.fullmatch(SHA, agent["promptSha256"])
                    and agent["toolIds"] == list(HEADLESS_TOOL_IDS), "Unsupported artifact Agent definition")
        return cls(path, digest, hashlib.sha256(checks).hexdigest(), manifest)


def local_docker():
    require(platform.system() in ("Linux", "Darwin") and shutil.which("docker"),
            "Local Docker and Compose are required")
    require(not os.getenv("DOCKER_CONTEXT") and os.getenv("DOCKER_HOST", "") in ("", DOCKER_HOST),
            "Remote Docker is not supported")


async def docker(*args: str) -> str:
    local_docker()
    proc = await asyncio.create_subprocess_exec(
        "docker", "--host=" + DOCKER_HOST, *args, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL)
    try:
        output, _ = await asyncio.wait_for(proc.communicate(), 15)
    except BaseException:
        if proc.returncode is None:
            proc.kill()
            await proc.wait()
        raise
    require(proc.returncode == 0, "Local Docker inspection failed")
    return output.decode().strip()


async def inspect_trial(session: str) -> tuple[str, str]:
    project = _sanitize_docker_compose_project_name(session)
    label = "label=com.docker.compose.project=" + project
    container = await docker("ps", "--no-trunc", "-q", "--filter", label)
    require(re.fullmatch(SHA, container), "Expected only a single running container")
    fields = await docker(
        "inspect", "--type=container", "--format",
        '{{.Image}}|{{index .Config.Labels "com.docker.compose.service"}}|{{.HostConfig.NetworkMode}}|'
        '{{.HostConfig.Privileged}}|{{len .Mounts}}|{{.HostConfig.PidMode}}|{{json .HostConfig.SecurityOpt}}|'
        '{{json .HostConfig.CapDrop}}|{{len .HostConfig.PortBindings}}', container)
    image, service, network, privilege, mounts, pid, options, drop, ports = fields.split("|")
    require(re.fullmatch("sha256:" + SHA, image) and service == "main" and network == "none"
            and privilege == "false" and mounts == "0" and pid == "" and ports == "0"
            and "no-new-privileges:true" in json.loads(options or "[]")
            and "NET_RAW" in {cap.removeprefix("CAP_") for cap in json.loads(drop or "[]")},
            "Unsafe task container")
    arch = await docker("image", "inspect", "--format", "{{.Os}}/{{.Architecture}}", image)
    require(arch == "linux/amd64", "Expected a Linux amd64 image")
    return container, image
