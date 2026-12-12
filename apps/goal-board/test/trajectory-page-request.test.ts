import assert from "node:assert/strict";
import { test } from "node:test";
import {
  trajectoryPageNavigation,
  trajectoryPageScopeKey,
  trajectoryPageSearch,
  type TrajectoryPageScope,
} from "../src/trajectory-page-request";

function scope(overrides: Partial<TrajectoryPageScope> = {}): TrajectoryPageScope {
  return {
    goalId: "goal",
    runId: "run",
    category: "All events",
    range: null,
    executionUnitId: undefined,
    refresh: 0,
    ...overrides,
  };
}

test("page scope identity covers every field that restarts the window", () => {
  const base = trajectoryPageScopeKey(scope());
  assert.equal(trajectoryPageScopeKey(scope()), base);
  for (const changed of [
    scope({ goalId: "other-goal" }),
    scope({ runId: "other-run" }),
    scope({ category: "decision" }),
    scope({ range: [1, 2] }),
    scope({ executionUnitId: "unit-1" }),
    scope({ refresh: 1 }),
  ]) {
    assert.notEqual(trajectoryPageScopeKey(changed), base);
  }
});

test("request kind is the window navigation direction", () => {
  assert.equal(trajectoryPageNavigation({ kind: "replace" }), "replace");
  assert.equal(trajectoryPageNavigation({ kind: "prepend", cursor: "cursor-before" }), "prepend");
  assert.equal(trajectoryPageNavigation({ kind: "append", cursor: "cursor-after" }), "append");
});

test("a replace request carries only the window identity", () => {
  assert.equal(trajectoryPageSearch(scope(), { kind: "replace" }, 9).toString(), "runId=run");
  assert.equal(
    trajectoryPageSearch(
      scope({ category: "decision", range: [3, 8], executionUnitId: "unit-1" }),
      { kind: "replace" },
      9,
    ).toString(),
    "runId=run&category=decision&fromSequence=3&toSequence=8&executionUnitId=unit-1",
  );
});

test("an event jump starts its first request at the recorded watermark", () => {
  const params = trajectoryPageSearch({
    goalId: "g", runId: "r", category: "All events", range: [17, 17], executionUnitId: undefined,
    watermark: 32, refresh: 0,
  }, { kind: "replace" }, undefined);
  assert.deepEqual(Object.fromEntries(params), { runId: "r", fromSequence: "17", toSequence: "17", watermark: "32" });
});

test("a cursor request pins the cursor, direction and displayed commit watermark", () => {
  const earlier = trajectoryPageSearch(scope(), { kind: "prepend", cursor: "cursor-before" }, 42);
  assert.equal(earlier.get("cursor"), "cursor-before");
  assert.equal(earlier.get("direction"), "backward");
  assert.equal(earlier.get("watermark"), "42");

  const later = trajectoryPageSearch(scope(), { kind: "append", cursor: "cursor-after" }, 42);
  assert.equal(later.get("cursor"), "cursor-after");
  assert.equal(later.get("direction"), "forward");
  assert.equal(later.get("watermark"), "42");

  const unpinned = trajectoryPageSearch(scope(), { kind: "append", cursor: "cursor-after" }, undefined);
  assert.equal(unpinned.get("watermark"), null);
});
