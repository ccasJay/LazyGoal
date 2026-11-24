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

test("trajectory run and category selects reserve trailing clearance for the custom chevron", async () => {
  const trajectoryCss = await readFile(join(import.meta.dirname, "..", "src", "trajectory.css"), "utf8");
  const runSelect = trajectoryCss.match(/\.trace-workbench\s+\.tr-runbar\s+\[data-slot="native-select"\]\s*\{([^}]*)\}/);
  assert.ok(runSelect, "trace-workbench run select rule required");
  assert.match(runSelect![1]!, /padding:\s*0\s+28px\s+0\s+8px/);

  const runIcon = trajectoryCss.match(/\.trace-workbench\s+\.tr-runbar\s+\[data-slot="native-select-icon"\][^{]*\{([^}]*)\}/);
  assert.ok(runIcon, "trace-workbench native-select-icon alignment rule required");
  assert.match(runIcon![1]!, /right:\s*8px/);
});
