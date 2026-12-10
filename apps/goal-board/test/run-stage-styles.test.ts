import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

async function readStyleCss(): Promise<string> {
  return readFile(join(import.meta.dirname, "..", "src", "style.css"), "utf8");
}

test("timeline stages keep their committed terminal styles", async () => {
  const style = await readStyleCss();
  for (const selector of [
    ".timeline-stage-target",
    ".timeline-run-summary",
    ".timeline-activity",
    ".timeline-activity-heading",
    ".timeline-activity-members",
    ".timeline-activity-member-heading",
    ".timeline-activity-status",
    ".timeline-terminal",
  ]) {
    assert.match(
      style,
      new RegExp(`${selector.replace(/\./g, "\\.")}\\s*\\{`),
      `${selector} must be styled in style.css`,
    );
  }
});

test("ordinary Run end uses neutral styling; failure stays conspicuous", async () => {
  const style = await readStyleCss();
  assert.match(style, /\.timeline-terminal\s*\{[^}]*color:\s*var\(--muted\)/);
  assert.doesNotMatch(style, /\.timeline-terminal\.completed|\.task-state\.completed|\.status-dot\.completed/);
  assert.match(style, /\.timeline-terminal\.failed\s*\{[^}]*color:\s*var\(--danger\)/);
  assert.match(style, /\.timeline-terminal\.cancelled/);
});

test("rejected activity uses the warning surface", async () => {
  const style = await readStyleCss();
  const match = style.match(/\.timeline-activity-status\.rejected\s*\{([^}]*)\}/);
  assert.ok(match, ".timeline-activity-status.rejected rule required");
  assert.match(match![1]!, /var\(--warning\)/);
});

test("stage heading aligns icon and wrapped title in a two-column grid", async () => {
  const style = await readStyleCss();
  const line = style.match(/\.timeline-stage-line\s*\{([^}]*)\}/);
  assert.ok(line, ".timeline-stage-line rule required");
  assert.match(line![1]!, /display:\s*grid/);
  assert.match(line![1]!, /grid-template-columns:\s*auto\s+minmax\(0,\s*1fr\)/);
  const copy = style.match(/\.timeline-stage-copy\s*\{([^}]*)\}/);
  assert.ok(copy, ".timeline-stage-copy rule required");
  assert.match(copy![1]!, /flex-wrap:\s*wrap/);
});

test("grouped member detail aligns trajectory action to the trailing column without nested left border", async () => {
  const style = await readStyleCss();
  const detail = style.match(/\.timeline-activity-member-detail\s*\{([^}]*)\}/);
  assert.ok(detail, ".timeline-activity-member-detail rule required");
  assert.match(detail![1]!, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/);
  const trajectory = style.match(/\.timeline-activity-member-detail\s*>\s*\.timeline-activity-trajectory\s*\{([^}]*)\}/);
  assert.ok(trajectory, "grouped member trajectory button rule required");
  assert.match(trajectory![1]!, /grid-column:\s*2/);
  assert.match(trajectory![1]!, /justify-self:\s*end/);
  const lifecycle = style.match(/\.timeline-activity-member-lifecycle\s*\{([^}]*)\}/);
  assert.ok(lifecycle, ".timeline-activity-member-lifecycle rule required");
  assert.doesNotMatch(lifecycle![1]!, /border-left:\s*var\(--border-width\)/);
});
