import assert from "node:assert/strict";
import { test } from "node:test";

import {
    analyzeCrapSourceFiles,
    calculateCrap,
} from "../src/archviewer/crap-analysis";

test("CRAP uses the square of cyclomatic complexity and branch coverage", () => {
    assert.equal(calculateCrap(2, 0.5), 2.5);
    assert.equal(calculateCrap(2, 0), 6);
    assert.equal(calculateCrap(2, 1), 2);
    assert.equal(calculateCrap(2, null), null);
});

test("function coverage prefers branch records within the function range", () => {
    const source = [
        "function choose(value: number) {",
        "    if (value > 0) return 1;",
        "    return 0;",
        "}",
    ].join("\n");
    const lcov = [
        "SF:packages/runtime/src/choose.ts",
        "BRDA:2,0,0,1",
        "BRDA:2,0,1,0",
        "end_of_record",
    ].join("\n");

    const [file] = analyzeCrapSourceFiles([
        { path: "packages/runtime/src/choose.ts", text: source },
    ], lcov);
    assert.ok(file);
    assert.equal(file.functions.length, 1);
    assert.deepEqual(file.functions[0], {
        name: "choose",
        startLine: 1,
        endLine: 4,
        cyclomaticComplexity: 2,
        coverage: 0.5,
        coverageKind: "branch",
        crap: 2.5,
    });
});

test("function coverage falls back to line records when no branch record exists", () => {
    const source = [
        "function sameName() {",
        "    return 1;",
        "}",
    ].join("\n");
    const lcov = [
        "SF:packages/runtime/src/a/index.ts",
        "DA:1,0",
        "DA:2,0",
        "DA:3,0",
        "end_of_record",
        "SF:packages/runtime/src/b/index.ts",
        "DA:1,1",
        "DA:2,1",
        "DA:3,1",
        "end_of_record",
    ].join("\n");

    const files = analyzeCrapSourceFiles([
        { path: "packages/runtime/src/a/index.ts", text: source },
        { path: "packages/runtime/src/b/index.ts", text: source },
    ], lcov);
    const first = files.find((file) => file.path === "packages/runtime/src/a/index.ts");
    const second = files.find((file) => file.path === "packages/runtime/src/b/index.ts");
    assert.equal(first?.functions[0]?.coverage, 0);
    assert.equal(first?.functions[0]?.coverageKind, "line");
    assert.equal(first?.functions[0]?.crap, 2);
    assert.equal(second?.functions[0]?.coverage, 1);
    assert.equal(second?.functions[0]?.coverageKind, "line");
    assert.equal(second?.functions[0]?.crap, 1);
});

test("nested functions keep their own names and ranges", () => {
    const source = [
        "function outer(value: number) {",
        "    function inner(flag: boolean) {",
        "        if (flag) return 1;",
        "        return 0;",
        "    }",
        "    if (value > 0) return inner(true);",
        "    return inner(false);",
        "}",
    ].join("\n");
    const lcov = [
        "SF:packages/runtime/src/nested.ts",
        "BRDA:3,0,0,1",
        "BRDA:3,0,1,1",
        "BRDA:6,0,0,0",
        "BRDA:6,0,1,0",
        "end_of_record",
    ].join("\n");

    const [file] = analyzeCrapSourceFiles([
        { path: "packages/runtime/src/nested.ts", text: source },
    ], lcov);
    assert.ok(file);
    assert.deepEqual(
        file.functions.map(({ name, startLine, endLine, cyclomaticComplexity }) => ({
            name,
            startLine,
            endLine,
            cyclomaticComplexity,
        })),
        [
            { name: "outer", startLine: 1, endLine: 8, cyclomaticComplexity: 2 },
            { name: "inner", startLine: 2, endLine: 5, cyclomaticComplexity: 2 },
        ],
    );
    assert.equal(file.functions.find((fn) => fn.name === "inner")?.coverage, 1);
});

test("missing coverage observations produce a null CRAP", () => {
    const source = [
        "function uncovered() {",
        "    return 1;",
        "}",
    ].join("\n");

    const [file] = analyzeCrapSourceFiles([
        { path: "packages/runtime/src/uncovered.ts", text: source },
    ], "");
    assert.ok(file);
    assert.equal(file.functions[0]?.coverage, null);
    assert.equal(file.functions[0]?.coverageKind, null);
    assert.equal(file.functions[0]?.crap, null);
});
