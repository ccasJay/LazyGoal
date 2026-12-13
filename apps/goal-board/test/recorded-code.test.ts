import assert from "node:assert/strict";
import test from "node:test";
import type { BrowserTrajectoryDetail } from "../../../packages/web-contracts/src";
import { readRecordedCode, previewLines, previewText, requestRange, readLifecycle } from "../src/files/recorded-code";

const key = { goalId: "A", runId: "R", actionId: "read1", sequence: 2, watermark: 9 };
const text = Array.from({ length: 13 }, (_, i) => `line ${i+12}`).join("\n");
function detail(n: number, confirmed = true): BrowserTrajectoryDetail {
  const observation = { kind: "success", output: { path: "src/main.ts", startLine: 12, endLine: 24, text, eof: true, truncated: false } };
  return { event: { goalId: "A", runId: "R", eventId: `e${n}`, actionId: "read1", sequence: n,
    occurredAt: "2026-01-01", phase: "executing", eventType: n === 6 ? "observation_recorded" : "tool_started",
    payload: { type: n === 6 ? "observation_recorded" : "tool_started", actionId: "read1", observation } },
    input: { path: "src/main.ts", startLine: 12, endLine: 40 }, result: observation, correlation: { actionId: "read1" },
    related: { observation: 6 }, committedThroughSequence: 9, payloadBytes: 250, toolDurationMs: null, observationConfirmed: confirmed };
}

test("按同一调用和水位重读提交事实，卡片和全文维持原始行号", async () => {
  const calls: number[] = [];
  const r = await readRecordedCode(key, async (seq, w) => { assert.equal(w, 9); calls.push(seq); return detail(seq); });
  assert.deepEqual(calls, [2, 6]); assert.equal(requestRange(r), "12–40"); assert.equal(r.text, text);
  assert.deepEqual(previewLines(r), ["line 12", "line 13", "line 14", "line 15", "line 16", "line 17"]);
  assert.deepEqual(previewLines({ ...r, text: "" }), []);
  assert.deepEqual(previewLines({ ...r, text: "partial", endLine: 12, truncated: true }), ["partial"]);
});

test("未提交、排除、超限及错位的记录不会取磁盘正文", async () => {
  for (const mutate of [
    (d: BrowserTrajectoryDetail) => ({ ...d, observationConfirmed: false }),
    (d: BrowserTrajectoryDetail) => ({ ...d, event: { ...d.event, goalId: "B" } }),
    (d: BrowserTrajectoryDetail) => ({ ...d, correlation: { actionId: "other" } }),
    (d: BrowserTrajectoryDetail) => ({ ...d, related: { observation: 10 } }),
    (d: BrowserTrajectoryDetail) => ({ ...d, event: { ...d.event, eventType: "tool_finished" } }),
    (d: BrowserTrajectoryDetail) => ({ ...d, event: { ...d.event, payload: { type: "observation_recorded", actionId: "read1", observation: { kind: "failure" } } } }),
  ]) await assert.rejects(readRecordedCode(key, async n => mutate(detail(n))));
  for (const msg of ["event_not_found", "trajectory_detail_too_large"]) {
    await assert.rejects(readRecordedCode(key, async n => { if (n === 6) throw new Error(msg); return detail(n); }), new RegExp(msg));
  }
});


test("已确认文件预览只省略普通成功步骤，审批、失败、第二次尝试保留", () => {
  const entries = [
    { kind: "approval", title: "Action approved" }, { kind: "retry", title: "Tool attempt 1 started" },
    { kind: "execution", title: "Tool started" }, { kind: "result", title: "Result saved" },
    { kind: "approval", title: "Permission requested" }, { kind: "retry", title: "Tool attempt 1 failed" },
    { kind: "retry", title: "Tool attempt 2 started" },
  ] as const;
  assert.deepEqual(readLifecycle(entries, true), entries.slice(4));
  assert.equal(readLifecycle(entries, false), entries);
});

test("copyable preview is the exact visible prefix without source lines outside the card", () => {
  const text = "  one\r\n\t two\r\nthree";
  assert.equal(previewText(text, ["  one", "\t two"]), "  one\r\n\t two\r\n");
  assert.equal(previewText(text, ["  one", "\t two", "three"]), text);
  assert.equal(previewText(text, []), "");
});
