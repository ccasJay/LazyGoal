"""本机 Harbor Viewer，复用正式评测入口和当前项目配置。"""

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from threading import Lock

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import harbor.viewer
import uvicorn
from fastapi import HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from experiment import Experiment, PRESETS, Storage, read_yaml
from isolated import BASE, LazyGoalEnvironmentError, require
from lifecycle import attempt_path, digest, lock_run, run_path, task_state
from model_proxy import resolve_upstream
from run import create_experiment
from viewer_jobs import publish


class Options(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    live: bool
    parallel: int = Field(default=2, ge=1, le=2)
    refresh: bool = False


class Launch(Options):
    experiment: Experiment


def is_locked(root):
    try:
        with lock_run(root):
            return False
    except LazyGoalEnvironmentError:
        return True


def create_viewer(storage):
    reports = storage.reports().resolve()
    jobs = reports.parent / "viewer-jobs" if storage.project_id else reports / ".viewer-jobs"
    jobs.mkdir(mode=0o700, parents=True, exist_ok=True)
    static = Path(harbor.viewer.__file__).parent / "static"
    native = (static / "index.html").read_text().replace(
        "</head>", '<script type="module" src="/lazygoal/entry.js"></script></head>')
    app = harbor.viewer.create_app(jobs)
    app.mount("/assets", StaticFiles(directory=static / "assets"))
    if (static / "fonts").exists():
        app.mount("/fonts", StaticFiles(directory=static / "fonts"))
    app.mount("/lazygoal", StaticFiles(directory=BASE / "viewer"))
    children = {}
    mutex = Lock()
    published = {}

    @app.exception_handler(LazyGoalEnvironmentError)
    async def blocked(request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=400)

    @app.middleware("http")
    async def local_operations(request: Request, call_next):
        # 只有本机同源面板可启动试验；原生启动和外发接口不接收此项目的完整轨迹。
        host = request.url.hostname
        if host not in ("127.0.0.1", "localhost", "::1"):
            return JSONResponse({"detail": "Local viewer only"}, status_code=403)
        if request.method not in ("GET", "HEAD"):
            if (not request.url.path.startswith("/api/lazygoal/") or
                    request.headers.get("origin") != str(request.base_url).rstrip("/") or
                    request.headers.get("x-lazygoal") != "viewer"):
                return JSONResponse({"detail": "Only local benchmark controls are enabled"}, status_code=403)
        response = await call_next(request)
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        if request.url.path.startswith("/api/") and "text/html" in response.headers.get("content-type", ""):
            response.headers["Content-Security-Policy"] = "sandbox; default-src 'none'; style-src 'unsafe-inline'"
        return response

    def read_run(root):
        spec = Experiment.model_validate_json((root / "experiment.json").read_bytes())
        plan_file = root / "plan.json"
        plan = json.loads(plan_file.read_text()) if plan_file.exists() else None
        if plan:
            rows = {task: task_state(root, task) for task in spec.tasks}
        else:
            rows = json.loads((root / "summary.json").read_text())
            rows = {task: rows[task] for task in spec.tasks if task in rows}
        active = root.name in children and children[root.name].poll() is None
        if not active:
            children.pop(root.name, None)
        active = active or (plan is not None and is_locked(root))
        live = plan["live"] if plan else any((root / task / "live").exists() for task in rows)
        for task, row in rows.items():
            folder = attempt_path(root, task, row.get("attempt", 1))
            row["hasReport"] = (folder / "report.html").is_file()
        startup_error = None
        log = root / "worker.log"
        if not active and log.is_file():
            with log.open("rb") as stream:
                stream.seek(max(0, log.stat().st_size - 4096))
                tail = stream.read().decode(errors="replace").splitlines()
            if tail and tail[-1].startswith("Stopped: "):
                startup_error = tail[-1]
        complete = sum(r["status"] in ("scored", "controls_passed") for r in rows.values())
        job = None
        if complete:
            if root.name not in published or published[root.name][0] != complete:
                job = publish(root, rows, jobs, "live" if live else "offline")
                published[root.name] = (complete, job)
            job = published[root.name][1]
        return dict(id=root.name, created=(root / "experiment.json").stat().st_mtime,
                    experiment=spec.model_dump(), active=active, live=live, rows=rows, job=job,
                    error=startup_error, paused=not active and (root / "stop").exists(),
                    stopping=active and (root / "stop").exists(),
                    resumable=bool(plan and plan.get("specHash") == digest(spec.model_dump())
                                   and not active and complete < len(spec.tasks)))

    @app.get("/api/lazygoal/runs")
    def runs():
        with mutex:
            results = []
            for root in reports.iterdir():
                if not root.is_dir() or root.is_symlink() or len(root.name) != 32:
                    continue
                try:
                    results.append(read_run(run_path(reports, root.name)))
                except (ValueError, OSError, KeyError, LazyGoalEnvironmentError) as exc:
                    print(f"Could not load {root.name}: {type(exc).__name__}", file=sys.stderr)
            return sorted(results, key=lambda r: r["created"], reverse=True)

    @app.get("/api/lazygoal/presets")
    def presets():
        return [read_yaml(BASE / "configs" / name) for name in PRESETS.values()]

    def start(root, spec, options):
        if any(p.poll() is None for p in children.values()):
            raise HTTPException(409, "Pause the running experiment first")
        if options.live:
            if spec.provider:
                resolve_upstream(spec)
            else:
                require(os.environ.get("OPENCODE_GO_API_KEY"), "Select a configured provider")
        _, archive = storage.artifact()
        if root is None:
            root = create_experiment(reports, spec, options.live, archive)
        else:
            info = read_run(root)
            require(info["resumable"] and options.live == info["live"], "Cannot resume this experiment")
            require(json.loads((root / "plan.json").read_text())["archive"] == archive, "Archive changed")
        command = [sys.executable, "-u", str(BASE / "run.py"), "--resume", root.name,
                   "--parallel", str(options.parallel)]
        if options.live:
            command.append("--live")
        if options.refresh:
            command.append("--refresh-controls")
        if sys.platform == "darwin" and shutil.which("caffeinate"):
            command = ["caffeinate", "-dimsu", *command]
        with (root / "worker.log").open("ab") as log:
            children[root.name] = subprocess.Popen(command, cwd=BASE, start_new_session=True, stdin=subprocess.DEVNULL,
                                                   stdout=log, stderr=subprocess.STDOUT)
        return {"id": root.name}

    @app.post("/api/lazygoal/runs")
    def launch(options: Launch):
        with mutex:
            return start(None, options.experiment, options)

    @app.post("/api/lazygoal/runs/{run_id}/resume")
    def resume(run_id: str, options: Options):
        with mutex:
            root = run_path(reports, run_id)
            require((root / "plan.json").exists(), "Unknown experiment")
            return start(root, Experiment.model_validate_json((root / "experiment.json").read_bytes()), options)

    @app.post("/api/lazygoal/runs/{run_id}/pause")
    def pause(run_id: str):
        root = run_path(reports, run_id)
        require((root / "plan.json").exists() and is_locked(root), "Experiment is not running")
        (root / "stop").touch()
        return {"id": run_id}

    @app.get("/api/lazygoal/runs/{run_id}/report/{task}")
    def report(run_id: str, task: str):
        root = run_path(reports, run_id)
        spec = Experiment.model_validate_json((root / "experiment.json").read_bytes())
        require(task in spec.tasks, "Unknown task")
        path = attempt_path(root, task, task_state(root, task).get("attempt", 1)) / "report.html"
        require(path.is_file() and path.resolve().is_relative_to(root), "Report unavailable")
        return FileResponse(path)

    @app.get("/{path:path}")
    def page(path: str):
        if path in ("run", "bench"):
            return FileResponse(BASE / "viewer/index.html")
        if path in ("favicon.ico", "favicon.svg"):
            return FileResponse(static / path)
        return HTMLResponse(native)

    runs()
    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    uvicorn.run(create_viewer(Storage.load()), host="127.0.0.1", port=args.port, access_log=False)
