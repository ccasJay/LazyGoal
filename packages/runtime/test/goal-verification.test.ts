import assert from "node:assert/strict";
import { test } from "node:test";
import { parseNodeTestInvocation, readGoalVerificationRequests, readNodeTestCounts } from "../src/index";

test("tracks the two module names the user refers to, not the names a model invents", () => {
    assert.deepEqual(readGoalVerificationRequests(
        "让 apps/goal-board 的 value 函数支持省略参数，保持传 true 和 false 的行为不变。"
        + "只修改这个模块的实现和对应测试，别动 packages/runtime 下的同名函数。"
        + "用 node --test 跑两个模块的测试，最后用中文简述改动和验证结果。",
    ), [{ kind: "node_test", scopes: ["apps/goal-board", "packages/runtime"] }]);
    assert.deepEqual(readGoalVerificationRequests("Run node --test test/one.test.ts. Run node --test test/two.test.ts."), [
        { kind: "node_test", scopes: ["test/one.test.ts"] },
        { kind: "node_test", scopes: ["test/two.test.ts"] },
    ]);
    assert.deepEqual(readGoalVerificationRequests("用 node --test 跑两个模块的测试。"), [{ kind: "unspecified_tests" }]);
    assert.deepEqual(readGoalVerificationRequests("不用跑测试了。"), [{ kind: "cancel_tests" }]);
    assert.deepEqual(readGoalVerificationRequests("Run the relevant tests."), [{ kind: "unspecified_tests" }]);
    for (const prompt of ["你好。", "How do I run node --test?", "怎么运行测试？", "Node can run tests with node --test.",
        "Show me how to run tests.", "I ran node --test yesterday."]) {
        assert.deepEqual(readGoalVerificationRequests(prompt), [], prompt);
    }
});

test("only direct Node test calls without shell composition or partial filters can prove scope", () => {
    assert.deepEqual(parseNodeTestInvocation("node --test --test-reporter=tap './test/value.test.ts'"), {
        paths: ["test/value.test.ts"],
    });
    assert.deepEqual(parseNodeTestInvocation("node --test"), { paths: [] });
    for (const command of ["node --test test/value.test.ts || true", "node --test test/*.ts", "node --test ../value.test.ts",
        "node --test test/value.test.ts > result.txt", "node --test --test-name-pattern=smoke", "node --test .ssh/file.test.ts",
        "node --test test/value.test.ts && echo ok", "echo 'node --test test/value.test.ts'"]) {
        assert.equal(parseNodeTestInvocation(command), undefined, command);
    }
});

test("requires consistent terminal counts and takes the real reporter footer over earlier output", () => {
    const passing = "ℹ tests 2\nℹ suites 0\nℹ pass 2\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0";
    const mixed = "# tests 3\n# suites 0\n# pass 1\n# fail 1\n# cancelled 0\n# skipped 1\n# todo 0";
    assert.deepEqual(readNodeTestCounts(passing + "\n" + mixed),
        { tests: 3, passed: 1, failed: 1, cancelled: 0, skipped: 1, todo: 0 });
    assert.equal(readNodeTestCounts("Tests passed"), undefined);
    assert.equal(readNodeTestCounts(passing.replace("pass 2", "pass 1")), undefined);
});

test("descriptions of prior results and quoted examples cannot withdraw the user's checks", () => {
    for (const text of ["No tests failed.", "The old code shipped without tests.", "> Never run tests",
        "Existing example\n```\nSkip tests.\n```"]) {
        assert.deepEqual(readGoalVerificationRequests(text), [], text);
    }
});
