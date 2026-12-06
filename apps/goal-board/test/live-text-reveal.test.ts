import assert from "node:assert/strict";
import test from "node:test";

import { commitTextRevealFrame, createTextRevealQueue, drainTextRevealQueue, terminalRevealBudget } from "../src/live-text-reveal";

test("display queue preserves arrival order and merges adjacent text from the same source", () => {
  const queue = createTextRevealQueue();
  queue.push({ sourceKey: "a", runId: "run-1", text: "Hel", truncated: false });
  queue.push({ sourceKey: "a", runId: "run-1", text: "lo", truncated: false });
  queue.push({ sourceKey: "b", runId: "run-1", text: "World", truncated: false });

  assert.deepEqual(queue.take(4), [
    { sourceKey: "a", runId: "run-1", text: "Hell", truncated: false },
  ]);
  assert.deepEqual(queue.take(5), [
    { sourceKey: "a", runId: "run-1", text: "o", truncated: false },
    { sourceKey: "b", runId: "run-1", text: "Worl", truncated: false },
  ]);
  assert.deepEqual(queue.take(5), [
    { sourceKey: "b", runId: "run-1", text: "d", truncated: false },
  ]);
  assert.equal(queue.pendingLength(), 0);
});

test("display queue never splits combined graphemes and marks truncation at the final slice", () => {
  const queue = createTextRevealQueue();
  const family = "👨‍👩‍👧‍👦";
  queue.push({ sourceKey: "a", runId: "run-1", text: `Ae\u0301${family}B`, truncated: true });

  assert.deepEqual(queue.take(3), [
    { sourceKey: "a", runId: "run-1", text: `Ae\u0301${family}`, truncated: false },
  ]);
  assert.deepEqual(queue.take(1), [
    { sourceKey: "a", runId: "run-1", text: "B", truncated: true },
  ]);
});

test("display queue can discard one source without changing other queued sources", () => {
  const queue = createTextRevealQueue();
  queue.push({ sourceKey: "a", runId: "run-1", text: "first", truncated: false });
  queue.push({ sourceKey: "b", runId: "run-2", text: "second", truncated: false });

  queue.clear("a");

  assert.equal(queue.hasPending("a"), false);
  assert.equal(queue.hasPending("b"), true);
  assert.equal(queue.pendingLength(), 6);
  assert.deepEqual(queue.take(20), [
    { sourceKey: "b", runId: "run-2", text: "second", truncated: false },
  ]);
});

test("hidden-view catch-up drains every source without splitting graphemes", () => {
  const queue = createTextRevealQueue();
  queue.push({ sourceKey: "reasoning", runId: "run-1", channel: "reasoning", text: "think ", truncated: false });
  queue.push({ sourceKey: "answer", runId: "run-1", text: "Ae\u0301👨‍👩‍👧‍👦", truncated: false });

  const drained = drainTextRevealQueue(queue);

  assert.deepEqual(drained.map((chunk) => [chunk.sourceKey, chunk.text]), [
    ["reasoning", "think "],
    ["answer", "Ae\u0301👨‍👩‍👧‍👦"],
  ]);
  assert.equal(queue.hasPending(), false);
});

test("terminal catch-up accelerates across frames and finishes before its fixed deadline", () => {
  let pending = 774;
  let elapsed = 0;
  let largestFrame = 0;
  while (pending > 0 && elapsed < 450) {
    const frameElapsed = Math.min(16, 450 - elapsed);
    const budget = terminalRevealBudget(pending, frameElapsed, 450 - elapsed);
    largestFrame = Math.max(largestFrame, budget);
    pending = Math.max(0, pending - budget);
    elapsed += frameElapsed;
  }

  assert.equal(pending, 0);
  assert.ok(elapsed <= 450);
  assert.ok(largestFrame < 100, `frames should reveal small batches, observed ${largestFrame}`);
  assert.equal(terminalRevealBudget(100, 16, 0), 100, "the hard deadline drains the remaining queue");
});

test("terminal catch-up takes only sources from its completed Run", () => {
  const queue = createTextRevealQueue();
  queue.push({ sourceKey: "a", runId: "run-1", text: "first goal", truncated: false });
  queue.push({ sourceKey: "b", runId: "run-2", text: "second goal", truncated: false });

  assert.deepEqual(queue.take(20, new Set(["a"])), [
    { sourceKey: "a", runId: "run-1", text: "first goal", truncated: false },
  ]);
  assert.equal(queue.hasPending("b"), true);
});

test("terminal catch-up includes text arriving after completion while keeping switched Goal text isolated", () => {
  const queue = createTextRevealQueue();
  queue.push({ sourceKey: "a", runId: "run-1", text: "answer", truncated: false });
  queue.push({ sourceKey: "b", runId: "run-2", text: "other", truncated: false });
  const completedRunSources = new Set(["a"]);

  const firstFrame = queue.take(3, completedRunSources);
  queue.push({ sourceKey: "a", runId: "run-1", text: " tail", truncated: false });
  const catchUp = queue.take(Number.MAX_SAFE_INTEGER, completedRunSources);

  assert.equal([...firstFrame, ...catchUp].map((chunk) => chunk.text).join(""), "answer tail");
  assert.equal(queue.hasPending("b"), true, "a newly selected Goal keeps its own reveal queue");
});

test("a terminal frame applies its final batch even when that batch empties the queue", () => {
  const queue = createTextRevealQueue();
  const sourceKey = "model_text:call-1:0";
  queue.push({ sourceKey, runId: "run-1", text: "first ", truncated: false });
  queue.push({ sourceKey, runId: "run-1", text: "last batch", truncated: false });
  const terminalChunks = queue.take(Number.MAX_SAFE_INTEGER, new Set([sourceKey]));
  let visible = "";

  const hasPending = commitTextRevealFrame(queue, terminalChunks, (chunks) => {
    visible += chunks.map((chunk) => chunk.text).join("");
  });

  assert.equal(hasPending, false);
  assert.equal(visible, "first last batch");
});
