import assert from "node:assert/strict";
import { test } from "node:test";
import { browserApi, readAccessToken, subscribeAccessToken } from "../src/api";
import { createWorkspaceRefreshController } from "../src/hooks/useWorkspaceContext";

test("readAccessToken and browserApi.hasAccessToken follow location hash changes", () => {
  const listeners = new Set<() => void>();
  const previousWindow = (globalThis as { window?: unknown }).window;
  const mockWindow = {
    location: { hash: "" },
    addEventListener(type: string, listener: () => void) {
      if (type === "hashchange") listeners.add(listener);
    },
    removeEventListener(type: string, listener: () => void) {
      if (type === "hashchange") listeners.delete(listener);
    },
  };
  (globalThis as { window?: unknown }).window = mockWindow;
  try {
    assert.equal(readAccessToken(), "");
    assert.equal(browserApi.hasAccessToken, false);

    let notifications = 0;
    const unsubscribe = subscribeAccessToken(() => {
      notifications += 1;
    });

    mockWindow.location.hash = "#session-token-123";
    for (const listener of listeners) listener();

    assert.equal(readAccessToken(), "session-token-123");
    assert.equal(browserApi.hasAccessToken, true);
    assert.equal(notifications, 1);

    unsubscribe();
    mockWindow.location.hash = "#session-token-456";
    for (const listener of listeners) listener();
    assert.equal(notifications, 1);
  } finally {
    if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = previousWindow;
  }
});

test("workspace refresh controller deduplicates concurrent refreshes without aborting in-flight requests", async () => {
  let calls = 0;
  let aborted = 0;
  let resolveFirst: ((value: { workspaceRoot: string; worktreeRoot: string | null; branch: string | null }) => void) | undefined;
  const received: Array<{ workspaceRoot: string; worktreeRoot: string | null; branch: string | null } | null> = [];
  const errors: boolean[] = [];

  const controller = createWorkspaceRefreshController({
    readWorkspace: (signal) => {
      calls += 1;
      signal.addEventListener("abort", () => {
        aborted += 1;
      });
      return new Promise((resolve) => {
        resolveFirst = resolve;
      });
    },
    onSuccess: (context) => {
      received.push(context);
      errors.push(false);
    },
    onError: () => {
      received.push(null);
      errors.push(true);
    },
  });

  controller.refresh();
  controller.refresh();
  assert.equal(calls, 1, "concurrent refresh reuses the in-flight request");
  assert.equal(aborted, 0, "refreshing again must not abort the in-flight request");

  resolveFirst?.({ workspaceRoot: "/repo", worktreeRoot: "/repo", branch: "dev" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(received, [{ workspaceRoot: "/repo", worktreeRoot: "/repo", branch: "dev" }]);
  assert.deepEqual(errors, [false]);

  controller.refresh();
  assert.equal(calls, 2, "a new refresh is allowed after the previous one settles");
  controller.dispose();
  assert.equal(aborted, 1, "disposing aborts only when tearing down with an in-flight request");
});
