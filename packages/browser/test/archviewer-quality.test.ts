import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { scanWorkspaceArchitecture } from "../src/archviewer/browser-architecture";
import { writeCrapSnapshot } from "../src/archviewer/crap-snapshot";
import { hashSource } from "../src/archviewer/source-fingerprint";

async function fixture() {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-quality-report-")));
    const put = async (path: string, value: string) => {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), value);
    };
    return { root, put, close: () => rm(root, { recursive: true, force: true }) };
}

const settle = "export function settle() { return 1; }";
const retry = "export function retry() { return 0; }";
const values = settle + "   \r\n" + retry + "\r\n";

test("combines current c8 rows with original Mutator counts and labels Crapper unverified", async () => {
    const { root, put, close } = await fixture();
    try {
        const file = "packages/runtime/src/queue/values.ts";
        await put(file, values);
        await put(".metrics/crap.edn", `{:entries [
            {:name "settle" :namespace "queue.values" :complexity 22 :coverage 0.0 :crap 99.0}
            {:name "retry" :namespace "queue.values" :complexity 1 :coverage 0.0 :crap 2.0}]}`);
        await put(".metrics/mutate/queue/values.edn", `{:version 1 :namespace "queue.values" :tested-at "2026-01-01T00:00:00Z"
            :source "${file}" :outcomes {} :forms [
            {:id "defn/settle" :file "${file}" :line 1 :end-line 1 :hash "${hashSource(settle)}"
                :killed 3 :survived 1 :uncovered 2 :sites 6}
            {:id "defn/retry" :line 2 :end-line 2 :hash "${hashSource(retry)}"
                :killed 0 :survived 0 :uncovered 0 :sites 0}]}`);
        const data = join(root, "workspace-data");
        await writeCrapSnapshot(data, { schemaVersion: 1, collectedAt: "2026-01-02T00:00:00Z",
            scope: "packages/runtime", coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
            files: [{ path: file, sourceHash: hashSource(values), functions: [{
                name: "settle", startLine: 1, endLine: 1, cyclomaticComplexity: 4, coverage: 0.25, coverageKind: "branch", crap: 10.75,
            }] }] });

        const graph = await scanWorkspaceArchitecture(root, { workspaceDataDirectory: data });
        assert.equal(graph.qualityIssues, undefined);
        assert.deepEqual(graph.files[0]?.quality, [
            { name: "settle", line: 1, coverage: { tool: "c8", freshness: "current", complexity: 4, ratio: 0.25, kind: "branch", crap: 10.75 },
                mutation: { freshness: "current", killed: 3, survived: 1, uncovered: 2, sites: 6 } },
            { name: "retry", line: 2, coverage: { tool: "crapper", freshness: "unknown", complexity: 1, ratio: 0, crap: 2 },
                mutation: { freshness: "current", killed: 0, survived: 0, uncovered: 0, sites: 0 } },
        ]);

        await put(file, values.replace("return 1", "return 4"));
        const changed = await scanWorkspaceArchitecture(root, { workspaceDataDirectory: data });
        const [first, second] = changed.files[0]?.quality ?? [];
        assert.equal(first?.coverage?.freshness, "stale");
        assert.equal(first?.mutation?.freshness, "stale");
        assert.equal(second?.mutation?.freshness, "current");
    } finally { await close(); }
});

test("does not attribute duplicated namespace functions, forged paths, or unsafe EDN to the graph", async () => {
    const { root, put, close } = await fixture();
    try {
        for (const project of ["alpha", "beta"]) await put(`packages/${project}/src/index.ts`, settle);
        await put(".metrics/crap.edn", '{:entries [{:name "settle" :namespace "index" :complexity 4 :coverage 20 :crap 9}]}');
        await put(".metrics/mutate/unrelated.edn", '{:version 1 :namespace "index" :source "../../other.ts" :forms [{:id "defn/settle" :line 1 :end-line 1 :killed 1 :survived 0 :uncovered 0 :sites 1}]}');
        await put(".metrics/mutate/unsupported.edn", '#custom {:version 1}');
        await symlink(join(root, ".metrics", "crap.edn"), join(root, ".metrics", "mutate", "linked.edn"));

        const graph = await scanWorkspaceArchitecture(root);
        assert.equal(graph.files.length, 2);
        assert.deepEqual(graph.qualityIssues, { invalidReports: 2, unmatchedEntries: 2, limited: false });
        assert.ok(graph.files.every((file) => file.quality === undefined));
    } finally { await close(); }
});

test("retains reports that do not cover every mutation without treating unevaluated sites as killed", async () => {
    const { root, put, close } = await fixture();
    try {
        const file = "src/settle.ts";
        await put(file, settle);
        await put(".metrics/crap.edn", '{:entries [{:name "settle" :namespace "settle" :complexity 1 :coverage nil :crap nil}]}');
        await put(".metrics/mutate/settle.edn", `{:version 1 :namespace "settle" :source "${file}" :forms [
           {:id "defn/settle" :line 1 :end-line 1 :hash "${hashSource(settle)}"
            :killed 1 :survived 0 :uncovered 1 :sites 4}]}`);
        const graph = await scanWorkspaceArchitecture(root);
        assert.deepEqual(graph.files[0]?.quality, [{
            name: "settle", line: 1,
            coverage: { tool: "crapper", freshness: "unknown", complexity: 1 },
            mutation: { freshness: "current", killed: 1, survived: 0, uncovered: 1, sites: 4 },
        }]);
    } finally { await close(); }
});
