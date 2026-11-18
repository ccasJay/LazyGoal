import assert from "node:assert/strict";
import { test } from "node:test";

import { readOptionalModelPreference } from "../src/cli";

test("模型偏好读取失败时返回 undefined，不阻断目录", async () => {
    assert.equal(await readOptionalModelPreference({
        get: async () => { throw new Error("Model preference file has an invalid or unsupported version."); },
    }), undefined);
});

test("模型偏好可读时原样返回", async () => {
    const preference = { family: "openai", name: "main", modelId: "gpt-4o" };
    assert.deepEqual(await readOptionalModelPreference({ get: async () => preference }), preference);
});
