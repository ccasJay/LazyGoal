import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { SpecDraftConflictError } from "../../runtime/src/index";
import { JsonFileRunSpecStore, RunSpecFileReadError, runSpecPath } from "../src/index";

function digest(content: string): string {
    return `sha256:${createHash("sha256").update(content, "utf8").digest("hex")}`;
}

test("a run spec store publishes without overwriting and reads only matching content", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-run-spec-"));
    try {
        const store = new JsonFileRunSpecStore(root);
        const content = "---\nfeature: demo\nstatus: proposed\n---\n";
        const first = await store.publish({ goalId: "goal-1", runId: "run-1", feature: "demo", content });
        assert.equal(first.digest, digest(content));
        assert.equal(first.bytes, Buffer.byteLength(content, "utf8"));
        const target = runSpecPath(root, "goal-1", "run-1");
        assert.equal(await readFile(target, "utf8"), content);

        const identical = await store.publish({ goalId: "goal-1", runId: "run-1", feature: "demo", content });
        assert.deepEqual(identical, first);

        await assert.rejects(
            store.publish({ goalId: "goal-1", runId: "run-1", feature: "demo", content: `${content}changed` }),
            SpecDraftConflictError,
        );
        assert.equal(await readFile(target, "utf8"), content);
        assert.equal(await store.read({ goalId: "goal-1", runId: "run-1", digest: first.digest }), content);
        await assert.rejects(
            store.read({ goalId: "goal-1", runId: "run-1", digest: `sha256:${"0".repeat(64)}` }),
            RunSpecFileReadError,
        );
        await assert.rejects(
            store.read({ goalId: "goal-1", runId: "missing", digest: first.digest }),
            RunSpecFileReadError,
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
