import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { DEFAULT_TOOL_IDS } from "../src/index";

const catalogUrl = new URL("../../../contracts/catalog.json", import.meta.url);
const benchmarkToolIds = ["submit_answer", "alfworld_reset", "alfworld_step", "bash_exec", "context_shell"] as const;
const expectedIdentities = new Set(
    [...DEFAULT_TOOL_IDS, ...benchmarkToolIds].map(toolId => `tool.${toolId}.input`),
);

type CatalogEntry = {
    readonly key: string;
    readonly protocol: { readonly identity: { readonly value?: unknown } };
    readonly generation: { readonly state: string };
};

async function readCatalogEntries(): Promise<CatalogEntry[]> {
    const index = JSON.parse(await readFile(catalogUrl, "utf8")) as { readonly modules: readonly string[] };
    const entries: CatalogEntry[] = [];
    for (const module of index.modules) {
        const fragment = JSON.parse(
            await readFile(new URL(`catalog/${module}.json`, catalogUrl), "utf8"),
        ) as { readonly entries: readonly CatalogEntry[] };
        entries.push(...fragment.entries);
    }
    return entries;
}

test("工具输入覆盖表与 Catalog 的实际生成登记一致", async () => {
    const entries = new Map((await readCatalogEntries()).map(entry =>
        [String(entry.protocol.identity.value), entry.generation.state] as const,
    ));

    for (const identity of expectedIdentities) {
        assert.equal(entries.get(identity), "enabled", identity);
    }
});
