import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserModelOption } from "../../../packages/web-contracts/src/index";
import { modelOptionEnabled } from "../src/components/ModelPicker";

const selectable = {
  id: "gpt-4o-mini",
  displayName: "gpt-4o-mini",
  selectable: true,
} as BrowserModelOption;

test("desktop read-only model picker disables selection while keeping the model visible", () => {
  assert.equal(modelOptionEnabled(selectable, undefined, false), true);
  assert.equal(modelOptionEnabled(selectable, undefined, true), false);
  assert.equal(modelOptionEnabled({ ...selectable, selectable: false }, undefined, false), false);
  assert.equal(modelOptionEnabled(selectable, "busy", false), false);
});
