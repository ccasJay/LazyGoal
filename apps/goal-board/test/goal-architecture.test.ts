import assert from "node:assert/strict";
import { test } from "node:test";
import { clearConnection, setConnection } from "../src/api-connection";
import { BrowserApiError } from "../src/api";
import {
  classifyGoalArchitectureFailure,
  goalArchitectureApi,
  selectGoalArchitectureFailureView,
} from "../src/archviewer/goal-architecture";

function useConnection(): void {
  setConnection({
    baseUrl: "http://127.0.0.1:9000",
    token: "connection-token",
    hostEpoch: "epoch-1",
  });
}

type Request = { readonly url: string; readonly method: string | undefined; readonly body: string | undefined };

function record(t: { mock: { method: Function } }, respond: () => Response): Request[] {
  const requests: Request[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({
      url,
      method: init?.method,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    return respond();
  });
  return requests;
}

test("Goal 架构读取使用项目与 Goal 作用域路由", async (t) => {
  useConnection();
  const requests = record(t, () => Response.json({ error: "directory_missing" }, { status: 404 }));

  await assert.rejects(goalArchitectureApi("project 1", "goal-1").readGraph(), (error: unknown) => {
    assert.ok(error instanceof BrowserApiError);
    assert.equal(error.code, "directory_missing");
    return true;
  });
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/projects/project%201/api/goals/goal-1/architecture",
    method: undefined,
    body: undefined,
  }]);
  clearConnection();
});

test("Goal 源码版本与依赖预览沿用同一 Goal 路由", async (t) => {
  useConnection();
  const requests = record(t, () => Response.json({
    sourceRevision: "rev-1",
    startLine: 1,
    referenceLine: 1,
    lines: ['import { value } from "../contracts";'],
  }));

  assert.deepEqual(await goalArchitectureApi("project-1", "goal-1").readSourceRevision(), { sourceRevision: "rev-1" });
  await goalArchitectureApi("project-1", "goal-1").readReference("a.ts", "b.ts", undefined, "call");
  assert.deepEqual(requests, [
    {
      url: "http://127.0.0.1:9000/api/projects/project-1/api/goals/goal-1/architecture/source-revision",
      method: undefined,
      body: undefined,
    },
    {
      url: "http://127.0.0.1:9000/api/projects/project-1/api/goals/goal-1/architecture/reference?from=a.ts&to=b.ts&kind=call",
      method: undefined,
      body: undefined,
    },
  ]);
  clearConnection();
});

test("Goal 指标采集按范围启动并读取状态", async (t) => {
  useConnection();
  const requests = record(t, () => Response.json({ scope: "packages/runtime", state: "running" }));
  const api = goalArchitectureApi("project-1", "goal-1");

  assert.deepEqual(await api.readMetricsRefresh("packages/runtime"), { scope: "packages/runtime", state: "running" });
  await api.startMetricsRefresh("packages/runtime");
  assert.deepEqual(requests, [
    {
      url: "http://127.0.0.1:9000/api/projects/project-1/api/goals/goal-1/architecture/metrics/refresh?scope=packages%2Fruntime",
      method: undefined,
      body: undefined,
    },
    {
      url: "http://127.0.0.1:9000/api/projects/project-1/api/goals/goal-1/architecture/metrics/refresh",
      method: "POST",
      body: JSON.stringify({ scope: "packages/runtime" }),
    },
  ]);
  clearConnection();
});

test("执行目录已删除与普通失败使用不同的展示状态", () => {
  assert.deepEqual(
    classifyGoalArchitectureFailure(new BrowserApiError("architecture_source_missing", 404, false)),
    { kind: "execution-directory-missing" },
  );
  assert.deepEqual(
    classifyGoalArchitectureFailure(
      new BrowserApiError("architecture_source_missing", 404, false, undefined, "/Users/me/repo"),
    ),
    { kind: "execution-directory-missing", directory: "/Users/me/repo" },
  );
  assert.deepEqual(
    classifyGoalArchitectureFailure(new BrowserApiError("directory_missing", 404, false, undefined, "/Users/me/old")),
    { kind: "execution-directory-missing", directory: "/Users/me/old" },
  );
  assert.deepEqual(
    classifyGoalArchitectureFailure(new BrowserApiError("project_not_found", 404, false)),
    { kind: "execution-directory-missing" },
  );
  assert.deepEqual(
    classifyGoalArchitectureFailure(new BrowserApiError("request_failed", 500, false)),
    { kind: "request-failed" },
  );
  assert.deepEqual(classifyGoalArchitectureFailure(new Error("network")), { kind: "request-failed" });
});

test("目录缺失响应体报告的原位置随错误传给界面", async (t) => {
  useConnection();
  record(t, () => Response.json({
    error: "architecture_source_missing",
    directory: "/Users/me/worktrees/goal-1",
  }, { status: 404 }));

  const failure = await goalArchitectureApi("project-1", "goal-1").readGraph().then(
    () => undefined,
    (error: unknown) => classifyGoalArchitectureFailure(error),
  );
  assert.deepEqual(failure, {
    kind: "execution-directory-missing",
    directory: "/Users/me/worktrees/goal-1",
  });
  clearConnection();
});

test("不可用状态优先显示服务端报告的原位置", () => {
  const missing = new BrowserApiError(
    "architecture_source_missing", 404, false, undefined, "/Users/me/worktrees/goal-1",
  );
  assert.deepEqual(
    selectGoalArchitectureFailureView(missing, { root: "/Users/me/repo", projectRoot: "/Users/me/repo" }),
    {
      kind: "unavailable",
      explanation: "The execution directory for this Goal is missing. Restore it to read its architecture.",
      path: "/Users/me/worktrees/goal-1",
    },
  );
  const unreported = new BrowserApiError("architecture_source_missing", 404, false);
  assert.equal(
    selectGoalArchitectureFailureView(unreported, { root: "/Users/me/repo", projectRoot: "/Users/me/project" }).path,
    "/Users/me/repo",
  );
  assert.equal(
    selectGoalArchitectureFailureView(unreported, { projectRoot: "/Users/me/project" }).path,
    "/Users/me/project",
  );
  assert.deepEqual(selectGoalArchitectureFailureView(unreported), {
    kind: "unavailable",
    explanation: "The execution directory for this Goal is missing. Restore it to read its architecture.",
  });
  assert.deepEqual(
    selectGoalArchitectureFailureView(new BrowserApiError("request_failed", 500, false, "scan failed")),
    { kind: "error", detail: "scan failed" },
  );
});

test("区分单个源码超限与扫描总量超限，且仅显示执行目录下的位置", async t => {
  useConnection();
  t.after(clearConnection);
  let body = { error: "architecture_source_too_large", path: "packages/runtime/src/runner.ts" };
  record(t, () => Response.json(body, { status: 413 }));
  const api = goalArchitectureApi("project-1", "goal-1");
  const failure = () => api.readGraph().then(() => assert.fail("expected an architecture failure"), selectGoalArchitectureFailureView);
  assert.deepEqual(await failure(), {
    kind: "error", rescan: true,
    detail: "Source file exceeds the 1 MiB limit: packages/runtime/src/runner.ts",
  });
  body = { error: "architecture_source_too_large", path: "/Users/me/private/repo.ts" };
  assert.deepEqual(await failure(), {
    kind: "error", rescan: true, detail: "A source file exceeds the 1 MiB limit.",
  });
  body = { error: "architecture_scan_limit", path: "not-relevant.ts" };
  assert.deepEqual(await failure(), {
    kind: "error", rescan: true, detail: "The total architecture scan budget was exceeded.",
  });
});
