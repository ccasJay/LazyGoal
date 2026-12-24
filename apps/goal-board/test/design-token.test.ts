import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { join } from "node:path";

async function readSource(...segments: string[]): Promise<string> {
  return readFile(join(import.meta.dirname, ...segments), "utf8");
}

test("design tokens define the three font size tiers", async () => {
  const style = await readSource("..", "src", "ui.css");
  assert.match(style, /--font-size-xs: 12px;/);
  assert.match(style, /--font-size-base: 14px;/);
  assert.match(style, /--font-size-title: 18px;/);
});

test("application styles use only the three shared font size tiers", async () => {
  for (const name of ["style.css", "workspace.css", "assistant/assistant.css"]) {
    const source = await readSource("..", "src", name);
    for (const match of source.matchAll(/(?<![-\w])font-size:\s*([^;}]+)/g)) {
      assert.match(match[1].trim(), /^var\(--font-size-(?:xs|base|title)\)(?:\s*!important)?$/, `${name}: ${match[0]}`);
    }
    for (const match of source.matchAll(/(?<![-\w])font:\s*([^;}]+)/g)) {
      assert.match(match[1].trim(), /^(?:inherit|var\(--font-size-(?:xs|base|title)\))/, `${name}: ${match[0]}`);
    }
  }
});

test("Assistant no longer imports the old workbench layout", async () => {
  const main = await readSource("..", "src", "main.tsx");
  assert.match(main, /<AssistantWorkspace\b/);
  assert.doesNotMatch(main, /WorkspaceShell|ProjectPicker|trajectory\.css|docked-workbench\.css/);
});
