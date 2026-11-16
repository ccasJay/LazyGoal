import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { runContextCli, loadContextRoles } from "../src/cli.js";
test("context CLI routes without starting web server and rejects missing configuration", async () => {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL("../../../bin/lazygoal.cjs", import.meta.url)), "eval", "context", "run"], { cwd: fileURLToPath(new URL("../../../", import.meta.url)), encoding: "utf8", timeout: 10000 });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Expected non-empty text/);
    assert.doesNotMatch(result.stdout, /http:\/\//);
    await assert.rejects(() => runContextCli(["invalid"]), /Usage/);
    await assert.rejects(() => loadContextRoles({}, process.cwd()), /Expected object/);
});
test("freeze CLI records an explicit hash approval without model configuration", async () => {
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { candidate } = await import("./fixtures.js");
    const { reviewCandidate, readFrozenCase } = await import("../src/corpus.js");
    const directory = await mkdtemp(join(tmpdir(), "context-cli-freeze-"));
    try {
        const source = join(directory, "candidate");
        await candidate(source);
        const hash = await reviewCandidate(source);
        const result = spawnSync(process.execPath, [fileURLToPath(new URL("../../../bin/lazygoal.cjs", import.meta.url)),
            "eval", "context", "freeze", "--candidate", source, "--corpus", join(directory, "corpus"),
            "--set", "challenge", "--version", "cli", "--approve-hash", hash, "--approved-by", "explicit-test-reviewer"],
            { cwd: fileURLToPath(new URL("../../../", import.meta.url)), encoding: "utf8", timeout: 10000 });
        assert.equal(result.status, 0, result.stderr);
        const frozen = await readFrozenCase(result.stdout.trim());
        assert.equal(frozen.candidateHash, hash);
        assert.equal(frozen.approvedBy, "explicit-test-reviewer");
    } finally { await rm(directory, { recursive: true, force: true }); }
});

test("top-level source import is invoked once with the injected adapter", async t => {
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const root = await mkdtemp(join(tmpdir(), "context-import-cli-")); t.after(() => rm(root, { recursive: true, force: true }));
    const result = spawnSync(process.execPath, [fileURLToPath(new URL("../../../bin/lazygoal.cjs", import.meta.url)), "eval", "context", "import", "--manifest", join(root, "missing.json"), "--output", join(root, "output")],
        { cwd: fileURLToPath(new URL("../../../", import.meta.url)), encoding: "utf8", timeout: 10000 });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /missing.json/);
    assert.doesNotMatch(result.stderr, /Source adapter required/);
});

test("角色身份由 family、连接名与模型组成，同模型跨连接不混同", async (t) => {
    const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const root = await mkdtemp(join(tmpdir(), "context-role-identity-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const settingsFile = join(root, "settings.json");
    await writeFile(settingsFile, `{
  "providers": {
    "openai": {
      "main": { "apiKey": "sk-main", "models": [{ "id": "shared-model", "contextWindow": 32768 }] }
    },
    "deepseek": {
      "mirror": { "apiKey": "sk-mirror", "models": [{ "id": "shared-model", "contextWindow": 32768 }] }
    }
  }
}
`);

    const roles = await loadContextRoles({
        capture: { selection: { family: "openai", name: "main", model: "shared-model" }, settingsFile },
        execution: { selection: { family: "deepseek", name: "mirror", model: "shared-model" }, settingsFile },
        judge: { selection: { family: "openai", name: "main", model: "shared-model" }, settingsFile },
    }, root);

    assert.ok(roles.capture.id.startsWith("openai/main:shared-model:"));
    assert.ok(roles.execution.id.startsWith("deepseek/mirror:shared-model:"));
    assert.equal(roles.capture.id, roles.judge.id);
    assert.notEqual(roles.capture.id, roles.execution.id);
    assert.equal(roles.capture.configuration?.family, "openai");
    assert.equal(roles.capture.configuration?.provider, "main");
});
