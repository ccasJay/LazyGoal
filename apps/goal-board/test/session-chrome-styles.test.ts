import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

async function readStyleCss(): Promise<string> {
  return readFile(join(import.meta.dirname, "..", "src", "style.css"), "utf8");
}

test("session mode intro renders as a centered notice bar", async () => {
  const style = await readStyleCss();
  const match = style.match(/\.session-intro\s*\{([^}]*)\}/);
  assert.ok(match, ".session-intro rule required");
  assert.match(match![1]!, /var\(--accent-ink\)/);
  assert.match(match![1]!, /text-align:\s*center/);
});

test("recoverable resume actions lay out horizontally and right-aligned", async () => {
  const style = await readStyleCss();
  const row = style.match(/\.composer-recover-row\s*\{([^}]*)\}/);
  assert.ok(row, ".composer-recover-row rule required");
  assert.match(row![1]!, /display:\s*grid/);
  const actions = style.match(/\.composer-recover-actions\s*\{([^}]*)\}/);
  assert.ok(actions, ".composer-recover-actions rule required");
  assert.match(actions![1]!, /display:\s*flex/);
  assert.match(actions![1]!, /justify-content:\s*flex-end/);
});

test("slash command candidates float above the composer with auto height instead of pushing controls out of view", async () => {
  const style = await readStyleCss();
  const candidates = style.match(/\.command-candidates\s*\{([^}]*)\}/);
  assert.ok(candidates, ".command-candidates rule required");
  assert.match(candidates![1]!, /position:\s*absolute/);
  assert.match(candidates![1]!, /bottom:\s*calc\(100%\s*\+\s*6px\)/);
  assert.match(candidates![1]!, /height:\s*auto/);
  assert.match(candidates![1]!, /min-height:\s*0/);
});

test("composer shell focus, disabled send cursor, error tint, and permission popover height preserve legibility", async () => {
  const style = await readStyleCss();
  assert.match(style, /\.composer:has\(textarea:focus\)\s*\{[^}]*border-bottom-color:\s*var\(--focus-ring\)/);
  assert.match(style, /\.composer \.send:disabled\s*\{[^}]*cursor:\s*default/);
  assert.match(style, /\.command-error\s*\{[^}]*background:\s*var\(--danger-soft\)/);
  assert.match(style, /\.permission-popover\s*\{[^}]*max-height:\s*min\(540px,\s*78vh\)/);
  assert.match(style, /\.composer-mode-chip\s*\{[^}]*font-size:\s*var\(--font-size-xs\)/);
});
