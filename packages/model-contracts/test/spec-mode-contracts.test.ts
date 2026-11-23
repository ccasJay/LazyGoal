import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createBoundModelOutputContractBundle,
    createBoundSpecWritingToolDeclarations,
    modelOutputBindings,
} from "../src/index";

test("Spec Writing declarations replace completion and plan tools with the draft submission", () => {
    const declarations = createBoundSpecWritingToolDeclarations([], modelOutputBindings, true);
    assert.deepEqual(declarations.map((declaration) => declaration.id).sort(), [
        "ask_user",
        "system_context_lookup",
        "system_fail_goal",
        "system_find_tools",
        "system_request_think",
        "system_submit_spec",
    ]);
    const submit = declarations.find((declaration) => declaration.id === "system_submit_spec");
    assert.ok(submit);
    const required = (submit.parametersSchema as { readonly required?: readonly string[] }).required;
    assert.deepEqual([...(required ?? [])].sort(), ["content", "feature"]);
});

test("the Spec Writing output bundle accepts draft submission and rejects ordinary completion", () => {
    const bundle = createBoundModelOutputContractBundle({ kind: "executing", runPurpose: "spec" }, modelOutputBindings);
    const decision = bundle.decode({
        result: { kind: "submit_spec", feature: "demo", content: "---\nfeature: demo\n---" },
    });
    assert.deepEqual(decision, {
        kind: "submit_spec",
        feature: "demo",
        content: "---\nfeature: demo\n---",
    });
    assert.throws(() =>
        bundle.decode({ result: { kind: "complete", summary: "done", evidenceSequences: [] } }),
    );
});

test("an ordinary output bundle rejects draft submission", () => {
    const bundle = createBoundModelOutputContractBundle({ kind: "executing" }, modelOutputBindings);
    assert.throws(() =>
        bundle.decode({ result: { kind: "submit_spec", feature: "demo", content: "x" } }),
    );
});
