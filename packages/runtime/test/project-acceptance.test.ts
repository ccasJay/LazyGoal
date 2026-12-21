import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createGoal } from "../src/domain";
import { buildAcceptanceLedger } from "../src/acceptance-ledger";
import { discoverProjectAcceptanceCandidates } from "../src/project-acceptance";
import { currentProtocols } from "./current-fixtures";

async function workspace(t: { after(fn: () => Promise<void>): void }) {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-project-acceptance-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

test("项目发现只读解析有界配置，候选保持建议与未授权且不执行脚本", async t => {
    const root = await workspace(t);
    const marker = join(root, "executed-marker");
    await writeFile(join(root, "package.json"), JSON.stringify({
        name: "fixture",
        scripts: {
            test: `node -e "require('node:fs').writeFileSync('executed-marker','x')"`,
            build: "tsc -p .",
            lint: "eslint .",
            typecheck: "tsc --noEmit",
            deploy: "echo secret-script-value-should-not-leak",
        },
    }));
    await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true } }));
    const discovery = await discoverProjectAcceptanceCandidates(root);
    assert.equal(discovery.status, "available");
    assert.ok(discovery.candidates.length >= 4);
    assert.ok(discovery.candidates.length <= 8);
    assert.equal(discovery.candidates.some((item) => item.command === "npm run test"), true);
    assert.equal(discovery.candidates.some((item) => item.sourcePath === "tsconfig.json"), true);
    for (const candidate of discovery.candidates) {
        assert.equal(candidate.executionAuthorization, "not_authorized");
        assert.equal(candidate.status, "unverified");
        assert.ok(candidate.label.length <= 160);
        assert.equal(candidate.id.startsWith("project:"), true);
    }
    const serialized = JSON.stringify(discovery);
    assert.equal(serialized.includes("secret-script-value-should-not-leak"), false);
    assert.equal(serialized.includes("executed-marker"), false);
    assert.equal(await import("node:fs/promises").then(fs => fs.readFile(marker).catch(() => undefined)), undefined);

    const ledger = buildAcceptanceLedger({
        goal: createGoal({
            ...currentProtocols, id: "g", runId: "r", promptBundleVersion: 1, maxSteps: 4,
            intent: "check: npm run test",
            profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash"] },
        }),
        checks: [],
        runOrder: new Map([["r", 1]]),
        project: discovery,
    });
    const projectConditions = ledger.conditions.filter((item) => item.source === "project");
    assert.ok(projectConditions.length >= 4);
    assert.ok(projectConditions.every((item) => item.assessment === "advisory"
        && item.status === "unverified" && item.active && item.executionAuthorization === "not_authorized"));
    assert.equal(ledger.projectDiscovery.candidateCount, discovery.candidates.length);
});

test("项目发现对缺失根、损坏或超限配置、链接根保持失败关闭", async t => {
    const missing = await discoverProjectAcceptanceCandidates(join(tmpdir(), "lazygoal-missing-project-root-" + Date.now()));
    assert.deepEqual(missing, { status: "unavailable", fingerprint: "", candidates: [] });
    assert.deepEqual(await discoverProjectAcceptanceCandidates(undefined), {
        status: "unavailable", fingerprint: "", candidates: [],
    });

    const root = await workspace(t);
    await writeFile(join(root, "package.json"), "{ malformed");
    await writeFile(join(root, "tsconfig.json"), "x".repeat(80_000));
    const malformed = await discoverProjectAcceptanceCandidates(root);
    assert.equal(malformed.status, "available");
    assert.equal(malformed.candidates.length, 0);

    const hugeRoot = await workspace(t);
    await writeFile(join(hugeRoot, "package.json"), JSON.stringify({
        scripts: { test: "node -e \"1\"" },
        padding: "x".repeat(80_000),
    }));
    const huge = await discoverProjectAcceptanceCandidates(hugeRoot);
    assert.equal(huge.status, "available");
    assert.equal(huge.candidates.some((item) => item.command === "npm run test"), false);

    const parent = await workspace(t);
    const linked = join(parent, "linked");
    await symlink(root, linked);
    const linkedDiscovery = await discoverProjectAcceptanceCandidates(linked);
    assert.equal(linkedDiscovery.status, "unavailable");
    assert.deepEqual(linkedDiscovery.candidates, []);
});
