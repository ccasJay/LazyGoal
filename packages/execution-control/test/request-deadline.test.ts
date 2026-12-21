import assert from "node:assert/strict";
import { test } from "node:test";

import {
    ExecutionAbortedError,
    MODEL_REQUEST_DEADLINE_ERROR_CODE,
    ModelRequestDeadlineError,
    isModelRequestDeadlineError,
    readModelRequestDeadline,
    withModelRequestDeadline,
} from "../src/index.js";

test("request deadline helper aborts only its scoped control with a typed error", async () => {
    const parent = new AbortController();
    const lease = withModelRequestDeadline({ signal: parent.signal }, 20);
    try {
        assert.ok(lease.control?.signal);
        assert.equal(lease.control.signal.aborted, false);
        assert.equal(readModelRequestDeadline(lease.control), undefined);
        await new Promise<void>((resolve) => {
            lease.control!.signal!.addEventListener("abort", () => resolve(), { once: true });
        });
        const deadline = readModelRequestDeadline(lease.control);
        assert.ok(deadline instanceof ModelRequestDeadlineError);
        assert.equal(deadline.code, MODEL_REQUEST_DEADLINE_ERROR_CODE);
        assert.equal(deadline.kind, "model_request_deadline");
        assert.equal(parent.signal.aborted, false);
        assert.equal(isModelRequestDeadlineError(deadline), true);
        assert.equal(isModelRequestDeadlineError(new ExecutionAbortedError()), false);
    } finally {
        lease.dispose();
    }
    const parentAbort = new AbortController();
    const abortedBefore = withModelRequestDeadline({ signal: parentAbort.signal }, 1_000);
    parentAbort.abort("user_interrupt");
    assert.equal(abortedBefore.control?.signal?.aborted, true);
    assert.equal(abortedBefore.control?.signal?.reason, "user_interrupt");
    assert.equal(readModelRequestDeadline(abortedBefore.control), undefined);
    abortedBefore.dispose();

    const noDeadline = withModelRequestDeadline({ signal: parent.signal }, undefined);
    assert.equal(noDeadline.control?.signal, parent.signal);
    noDeadline.dispose();
});

test("request deadline helper propagates a later parent cancellation reason", () => {
    const parent = new AbortController();
    const lease = withModelRequestDeadline({ signal: parent.signal }, 5_000);
    parent.abort("budget_time");
    assert.equal(lease.control?.signal?.aborted, true);
    assert.equal(lease.control?.signal?.reason, "budget_time");
    assert.equal(readModelRequestDeadline(lease.control), undefined);
    lease.dispose();
});
