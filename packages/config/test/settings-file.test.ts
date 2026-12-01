import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
    applySettingsEdits,
    parseSettingsText,
    readSettingsSnapshot,
    SettingsFileConflictError,
    SettingsFileError,
    updateSettingsFile,
    writeSettingsFile,
} from "../src/settings-file";

async function createDirectory(): Promise<string> {
    return mkdtemp(join(tmpdir(), "lazygoal-settings-"));
}

const COMMENTED = `{
  // 手写注释必须存活
  "providers": {
    "openai": {
      "mistral": {
        "baseUrl": "https://api.mistral.ai/v1",
        "models": [
          { "id": "model-a", "contextWindow": 128000, "maxOutputTokens": 8192 }
        ]
      }
    }
  },
  "selection": { "family": "openai", "name": "mistral", "model": "model-a" },
  "context": { "epochLimitTokens": 96000, "compactThresholdPercent": 80 }
}
`;

test("设置文件解析：接受注释与尾随逗号", () => {
    const parsed = parseSettingsText(`{
  // 注释
  "context": { "epochLimitTokens": 1, },
}
`);
    assert.deepEqual(parsed, { context: { epochLimitTokens: 1 } });
});

test("设置文件解析：语法错误报告行列并全部列出", () => {
    assert.throws(
        () => parseSettingsText(`{
  "context": { "epochLimitTokens": , },
}`),
        (error: unknown) => {
            assert.ok(error instanceof SettingsFileError);
            assert.equal(error.code, "INVALID_SETTINGS_FILE");
            assert.ok(error.diagnostics.length > 0);
            const [first] = error.diagnostics;
            assert.equal(first?.line, 2);
            assert.ok((first?.column ?? 0) > 0);
            return true;
        },
    );
});

test("设置文件解析：顶层必须是对象", () => {
    assert.throws(() => parseSettingsText("[1, 2]"), SettingsFileError);
});

test("设置文件读取：文件不存在时返回 undefined 且不创建文件", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");

    assert.equal(await readSettingsSnapshot(file), undefined);
    assert.deepEqual(await readdir(directory), []);
});

test("首次配置令牌不能覆盖读取后出现的设置文件", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");
    const empty = await readSettingsSnapshot(file, true);
    assert.ok(empty !== undefined);
    assert.deepEqual(parseSettingsText(empty.text), {});
    assert.deepEqual(await readdir(directory), []);

    await writeFile(file, empty.text, { flag: "wx" });
    await assert.rejects(
        updateSettingsFile(file, empty.version, [{ path: ["providers"], value: {} }], true),
        SettingsFileConflictError,
    );
    assert.equal(await readFile(file, "utf8"), empty.text);
});

test("按路径修改：只重写命中片段，注释与其它小节逐字节不变", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");
    await writeFile(file, COMMENTED, "utf8");

    const snapshot = await readSettingsSnapshot(file);
    assert.ok(snapshot !== undefined);

    const next = applySettingsEdits(snapshot.text, [
        { path: ["context", "epochLimitTokens"], value: 32000 },
    ]);

    assert.ok(next.includes("// 手写注释必须存活"));
    assert.ok(next.includes('"baseUrl": "https://api.mistral.ai/v1"'));
    assert.ok(next.includes('"epochLimitTokens": 32000'));
    assert.ok(next.includes('"compactThresholdPercent": 80'));
    assert.deepEqual(parseSettingsText(next), {
        providers: {
            openai: {
                mistral: {
                    baseUrl: "https://api.mistral.ai/v1",
                    models: [{ id: "model-a", contextWindow: 128000, maxOutputTokens: 8192 }],
                },
            },
        },
        selection: { family: "openai", name: "mistral", model: "model-a" },
        context: { epochLimitTokens: 32000, compactThresholdPercent: 80 },
    });
    assert.equal(
        next.replace('"epochLimitTokens": 32000', '"epochLimitTokens": 96000'),
        COMMENTED,
    );
});

test("按路径修改：undefined 删除字段与数组元素", async () => {
    const next = applySettingsEdits(COMMENTED, [
        { path: ["selection", "model"], value: undefined },
    ]);

    assert.deepEqual(parseSettingsText(next).selection, { family: "openai", name: "mistral" });
    assert.ok(next.includes("// 手写注释必须存活"));

    const removed = applySettingsEdits(COMMENTED, [
        { path: ["providers", "openai", "mistral", "models", 0], value: undefined },
    ]);
    assert.deepEqual(
        (parseSettingsText(removed).providers as { openai: { mistral: { models: unknown[] } } }).openai.mistral.models,
        [],
    );
});

test("设置文件写入：权限 0600、不留临时文件、返回内容摘要", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");

    const version = await writeSettingsFile(file, COMMENTED);

    assert.match(version.sha256, /^[0-9a-f]{64}$/);
    assert.ok(version.mtimeMs > 0);
    assert.deepEqual(await readdir(directory), ["settings.json"]);
    if (process.platform !== "win32") {
        assert.equal((await stat(file)).mode & 0o777, 0o600);
    }
    assert.equal(await readFile(file, "utf8"), COMMENTED);
});

test("设置文件写入：不可解析的文本被拒绝且不落盘", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");

    await assert.rejects(writeSettingsFile(file, "{"), SettingsFileError);
    assert.deepEqual(await readdir(directory), []);
});

test("按路径写回：令牌不一致时拒绝且磁盘不变", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");
    await writeSettingsFile(file, COMMENTED);
    const stale = await readSettingsSnapshot(file);
    assert.ok(stale !== undefined);

    const externallyEdited = COMMENTED.replace('"compactThresholdPercent": 80', '"compactThresholdPercent": 70');
    await writeFile(file, externallyEdited, "utf8");

    await assert.rejects(
        updateSettingsFile(file, stale.version, [{ path: ["context", "epochLimitTokens"], value: 32000 }]),
        (error: unknown) => {
            assert.ok(error instanceof SettingsFileConflictError);
            assert.equal(error.code, "SETTINGS_FILE_CONFLICT");
            assert.equal(error.expected.sha256, stale.version.sha256);
            assert.ok(error.actual !== undefined);
            assert.notEqual(error.actual.sha256, stale.version.sha256);
            return true;
        },
    );
    assert.equal(await readFile(file, "utf8"), externallyEdited);
});

test("按路径写回：令牌一致时原子替换并返回新令牌", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");
    await writeSettingsFile(file, COMMENTED);
    const snapshot = await readSettingsSnapshot(file);
    assert.ok(snapshot !== undefined);

    const version = await updateSettingsFile(file, snapshot.version, [
        { path: ["selection", "model"], value: "model-b" },
    ]);

    assert.notEqual(version.sha256, snapshot.version.sha256);
    const text = await readFile(file, "utf8");
    assert.deepEqual(parseSettingsText(text).selection, { family: "openai", name: "mistral", model: "model-b" });
    assert.ok(text.includes("// 手写注释必须存活"));
    assert.deepEqual(await readdir(directory), ["settings.json"]);

    const reread = await readSettingsSnapshot(file);
    assert.deepEqual(reread?.version.sha256, version.sha256);
});

test("按路径写回：修改结果不可解析时放弃写入", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");
    const broken = '{ "context": { "epochLimitTokens": } }\n';
    await writeFile(file, broken, "utf8");
    const snapshot = await readSettingsSnapshot(file);
    assert.ok(snapshot !== undefined);

    await assert.rejects(
        updateSettingsFile(file, snapshot.version, [{ path: ["selection"], value: { family: "openai" } }]),
        SettingsFileError,
    );
    assert.equal(await readFile(file, "utf8"), broken);
});

test("按路径写回：并发提交只有一个成功，另一个得到冲突", async () => {
    const directory = await createDirectory();
    const file = join(directory, "settings.json");
    await writeSettingsFile(file, COMMENTED);
    const snapshot = await readSettingsSnapshot(file);
    assert.ok(snapshot !== undefined);

    const results = await Promise.allSettled([
        updateSettingsFile(file, snapshot.version, [{ path: ["context", "epochLimitTokens"], value: 1000 }]),
        updateSettingsFile(file, snapshot.version, [{ path: ["context", "epochLimitTokens"], value: 2000 }]),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok((rejected[0] as PromiseRejectedResult).reason instanceof SettingsFileConflictError);

    const settled = parseSettingsText(await readFile(file, "utf8"));
    const context = settled.context as { epochLimitTokens: number; compactThresholdPercent: number };
    assert.ok(context.epochLimitTokens === 1000 || context.epochLimitTokens === 2000);
    assert.equal(context.compactThresholdPercent, 80);
});
