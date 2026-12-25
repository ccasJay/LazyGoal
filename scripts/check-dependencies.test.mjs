import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
    analyzeDependencies,
    checkDependencies,
    extractModuleSpecifiers,
} from "./check-dependencies.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function project(files, rules = {
    schemaVersion: 1,
    appDependencies: { app: ["contracts", "library"] },
    packageDependencies: { contracts: [], library: ["contracts"] },
}) {
    const root = await mkdtemp(path.join(tmpdir(), "lazygoal-dependencies-"));
    const put = async (name, contents) => {
        const target = path.join(root, name);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, contents);
    };
    for (const [name, contents] of Object.entries(files)) await put(name, contents);
    if (rules !== null) await put("architecture-rules.json", JSON.stringify(rules));
    return root;
}

test("当前仓库依赖边界通过", async () => {
    const count = await checkDependencies(repositoryRoot);
    assert.ok(count > 0);
});

test("允许已声明的包和应用依赖方向", async t => {
    const root = await project({
        "packages/contracts/src/index.ts": "export const value = 1;\n",
        "packages/library/src/index.ts": 'export { value } from "../../contracts/src/index";\n',
        "apps/app/src/index.ts": [
            'export { value } from "../../../packages/contracts/src/index";',
            'export { value as again } from "../../../packages/library/src/index";',
            "",
        ].join("\n"),
    });
    t.after(() => rm(root, { recursive: true, force: true }));
    assert.deepEqual(await analyzeDependencies(root), []);
});

test("拒绝未声明的包与应用的跨包依赖", async t => {
    const root = await project({
        "packages/contracts/src/index.ts": 'export { other } from "../../library/src/index";\n',
        "packages/library/src/index.ts": "export const other = 1;\n",
        "apps/app/src/index.ts": 'export { value } from "../../../packages/library/src/index";\n',
    }, {
        schemaVersion: 1,
        appDependencies: { app: ["contracts"] },
        packageDependencies: { contracts: [], library: ["contracts"] },
    });
    t.after(() => rm(root, { recursive: true, force: true }));
    assert.deepEqual(await analyzeDependencies(root), [
        "禁止依赖方向：apps/app 不得导入 packages/library（apps/app/src/index.ts 引用 ../../../packages/library/src/index）",
        "禁止依赖方向：packages/contracts 不得导入 packages/library（packages/contracts/src/index.ts 引用 ../../library/src/index）",
    ]);
});

test("拒绝跨应用、包反向导入应用与项目构建产物", async t => {
    const root = await project({
        "packages/contracts/src/index.ts": 'export { x } from "../../../apps/other/src/index";\n',
        "apps/app/src/index.ts": [
            'export { x } from "../../other/src/index";',
            'export { y } from "../../../packages/contracts/build/index.js";',
            "",
        ].join("\n"),
        "apps/other/src/index.ts": "export const x = 1;\n",
    }, {
        schemaVersion: 1,
        appDependencies: { app: ["contracts"] },
        packageDependencies: { contracts: [] },
    });
    t.after(() => rm(root, { recursive: true, force: true }));
    assert.deepEqual(await analyzeDependencies(root), [
        "禁止依赖方向：apps/app 不得导入 apps/other（apps/app/src/index.ts 引用 ../../other/src/index）",
        "禁止依赖方向：packages/contracts 不得导入 apps/other（packages/contracts/src/index.ts 引用 ../../../apps/other/src/index）",
        "禁止导入项目产物：apps/app/src/index.ts 引用 ../../../packages/contracts/build/index.js（packages/contracts/build/index.js）",
    ]);
});

test("架构规则缺失、无效或未覆盖包时明确失败", async t => {
    const files = {
        "packages/contracts/src/index.ts": "export const value = 1;\n",
        "packages/library/src/index.ts": "export const value = 2;\n",
    };
    const missing = await project(files, null);
    t.after(() => rm(missing, { recursive: true, force: true }));
    await assert.rejects(analyzeDependencies(missing), /架构规则无法检查：architecture-rules\.json 不存在/);

    const invalid = await project(files, "{ invalid");
    t.after(() => rm(invalid, { recursive: true, force: true }));
    await assert.rejects(analyzeDependencies(invalid), /架构规则无法检查：architecture-rules\.json 格式无效/);

    const incomplete = await project(files, {
        schemaVersion: 1,
        packageDependencies: { contracts: [] },
    });
    t.after(() => rm(incomplete, { recursive: true, force: true }));
    await assert.rejects(analyzeDependencies(incomplete), /架构规则无法检查：packageDependencies 缺少 packages\/library 的规则/);
});

test("模块引用提取覆盖导入、导出、动态导入与 require，忽略注释与字符串", () => {
    const source = [
        'import { a } from "./a";',
        'export type { B } from "./b";',
        'export * from "./c";',
        'const d = import("./d");',
        'const e = require("./e");',
        '// import "./comment";',
        'const text = "import x from \\"./string\\"";',
        "",
    ].join("\n");
    assert.deepEqual(extractModuleSpecifiers(source, "packages/example/src/index.ts"), [
        "./a", "./b", "./c", "./d", "./e",
    ]);
});
