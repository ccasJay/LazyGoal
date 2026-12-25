import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { REPOSITORY_ROOT, SIDECAR_ASSETS } from "../scripts/sidecar-manifest";

/**
 * 带资产引用的生产源码。
 *
 * @remarks
 * 这些文件里的 `new URL("./...", import.meta.url)` 在打包后相对产物目录解析，
 * 因此每个 specifier 都必须在构建清单中有对应条目。新增资产时必须同时更新清单，
 * 否则本测试失败。
 */
const ASSET_SOURCES = [
    "apps/goal-server/src/supervision/database.ts",
    "apps/goal-server/src/supervision/database-worker.mjs",
    "apps/goal-server/src/supervision/ledger.mjs",
    "packages/browser/src/goal-file-editor.ts",
    "packages/prompt-bundle/src/default-bundles.ts",
    "packages/prompt-bundle/src/global-system-prompt/template.ts",
    "packages/prompt-bundle/src/step-prompt/template.ts",
    "packages/prompt-bundle/src/step-prompt/think-template.ts",
    "packages/prompt-bundle/src/context-compaction/render.ts",
    "packages/spec-writing/src/index.ts",
    "packages/sandbox/src/program-sandbox.ts",
];

test("the sidecar manifest covers every bundle-relative asset reference", async () => {
    const referenced = new Set<string>();
    for (const source of ASSET_SOURCES) {
        const content = await readFile(join(REPOSITORY_ROOT, source), "utf8");
        for (const match of content.matchAll(/(?:new URL\(|from )"(\.[^"]+)"(?:,\s*import\.meta\.url\)|(?<=\.mjs"))/g)) {
            const specifier = match[1];
            if (specifier !== undefined) referenced.add(specifier);
        }
    }
    const declared = new Set(SIDECAR_ASSETS.map((asset) => asset.specifier));
    assert.equal(declared.size, SIDECAR_ASSETS.length, "sidecar manifest contains duplicate specifiers");

    assert.deepEqual(
        [...referenced].filter((specifier) => !declared.has(specifier)),
        [],
        "assets referenced by production source are missing from the sidecar manifest",
    );
    assert.deepEqual(
        [...declared].filter((specifier) => !referenced.has(specifier)),
        [],
        "the sidecar manifest copies assets no production source references",
    );
});

test("every sidecar asset source exists in the repository", async () => {
    for (const asset of SIDECAR_ASSETS) {
        assert.match(asset.specifier, /^\.\/[^.]/, `${asset.specifier} must stay inside the output directory`);
        const stats = await stat(join(REPOSITORY_ROOT, asset.source));
        assert.equal(stats.isFile(), true, `${asset.source} must be a regular file`);
    }
});
