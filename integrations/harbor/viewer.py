"""本机只读 Harbor Viewer，浏览已发布实验。"""

import argparse
import os
from pathlib import Path

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import harbor.viewer
import uvicorn
from fastapi import HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from experiment import Storage
from viewer_jobs import jobs_directory, publish_all


def create_viewer(storage):
    jobs = jobs_directory(storage)
    publish_all(storage, jobs)
    static = Path(harbor.viewer.__file__).parent / "static"
    app = harbor.viewer.create_app(jobs)
    app.mount("/assets", StaticFiles(directory=static / "assets"))
    if (static / "fonts").exists():
        app.mount("/fonts", StaticFiles(directory=static / "fonts"))

    @app.middleware("http")
    async def local_read_only(request: Request, call_next):
        host = request.url.hostname
        if host not in ("127.0.0.1", "localhost", "::1"):
            return JSONResponse({"detail": "Local viewer only"}, status_code=403)
        if request.method not in ("GET", "HEAD"):
            return JSONResponse({"detail": "Viewer is read-only"}, status_code=403)
        response = await call_next(request)
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        if request.url.path.startswith("/api/") and "text/html" in response.headers.get("content-type", ""):
            response.headers["Content-Security-Policy"] = "sandbox; default-src 'none'; style-src 'unsafe-inline'"
        return response

    @app.get("/{path:path}")
    def page(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        if path in ("favicon.ico", "favicon.svg"):
            return FileResponse(static / path)
        return FileResponse(static / "index.html")

    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    uvicorn.run(create_viewer(Storage.load()), host="127.0.0.1", port=args.port, access_log=False)
