import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

test("native select explicitly suppresses browser dropdown chrome across engines", async () => {
  const uiCss = await readFile(join(import.meta.dirname, "..", "src", "ui.css"), "utf8");
  const rule = uiCss.match(/\[data-slot="native-select"\]\s*\{([^}]*)\}/);
  assert.ok(rule, '[data-slot="native-select"] rule required in ui.css');
  assert.match(rule![1]!, /-webkit-appearance:\s*none/);
  assert.match(rule![1]!, /(?:^|[;\s])appearance:\s*none/);
  assert.match(rule![1]!, /background-image:\s*none/);
});
