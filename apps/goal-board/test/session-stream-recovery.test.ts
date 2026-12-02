import assert from "node:assert/strict";
import { test } from "node:test";
test("释放观察只回收浏览器本地资源，不中断宿主执行", async () => {
  const { releaseObservation } = await import("../src/session-stream-recovery");

  const release = releaseObservation();
  assert.equal(release.abortLocalReads, true);
  assert.equal(release.cancelPendingFrames, true);
  assert.equal(release.detachSubscription, true);
  assert.equal(release.sendInterrupt, false);
  assert.equal(release.revokeAcceptedInputs, false);
  assert.equal(release.closeHostRuntime, false);
});

test("只有明确的稳定拒绝停止当前订阅的自动重试", async () => {
  const { streamRejectionReason } = await import("../src/session-stream-recovery");
  class RejectionError extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  }
  for (const code of ["unauthorized", "project_not_open", "goal_not_found", "goal_unreadable"]) {
    assert.equal(streamRejectionReason(new RejectionError(code)), code);
  }
  assert.equal(streamRejectionReason(new RejectionError("stream_unavailable")), undefined);
  assert.equal(streamRejectionReason(new TypeError("Failed to fetch")), undefined);
  assert.equal(streamRejectionReason(undefined), undefined);
});
