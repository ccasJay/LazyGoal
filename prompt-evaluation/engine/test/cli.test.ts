import assert from "node:assert/strict";
import { test } from "node:test";

import { runPromptEvaluationCli } from "../cli.js";

test("Prompt Evaluation execution fails clearly without invoking the legacy runner", async () => {
    const errors: string[] = [];
    const exitCode = await runPromptEvaluationCli({ writeError: (line) => errors.push(line) });

    assert.equal(exitCode, 1);
    assert.deepEqual(errors, ["Prompt Evaluation execution is currently unsupported by the Worker/Trigger runtime."]);
});
