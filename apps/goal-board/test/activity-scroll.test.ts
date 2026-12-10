import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveScrollOutcome, resolveWheelFollow } from "../src/hooks/useActivityScroll";

test("collapsing timeline content while following does not pause follow", () => {
  const outcome = resolveScrollOutcome(
    { scrollHeight: 1600, scrollTop: 1000, clientHeight: 600 },
    { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 },
    undefined,
    true,
    false,
  );
  assert.equal(outcome, undefined);
});

test("shrinking the timeline viewport while following does not pause follow", () => {
  const outcome = resolveScrollOutcome(
    { scrollHeight: 1600, scrollTop: 1000, clientHeight: 460 },
    { scrollHeight: 1600, scrollTop: 1000, clientHeight: 600 },
    undefined,
    true,
    false,
  );
  assert.equal(outcome, undefined);
});

test("user scrolling upward beyond the bottom threshold pauses following", () => {
  const outcome = resolveScrollOutcome(
    { scrollHeight: 2400, scrollTop: 1650, clientHeight: 600 },
    { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 },
    undefined,
    true,
    false,
  );
  assert.deepEqual(outcome, { following: false, remember: true, loadEarlier: false });
});

test("appending text below the viewport without a user scroll does not detach following", () => {
  const outcome = resolveScrollOutcome(
    { scrollHeight: 2000, scrollTop: 1000, clientHeight: 600 },
    { scrollHeight: 1600, scrollTop: 1000, clientHeight: 600 },
    undefined, true, false,
  );
  assert.deepEqual(outcome, { following: true, remember: false, loadEarlier: false });
});

test("scrolling near the top when paused requests earlier activity", () => {
  const outcome = resolveScrollOutcome(
    { scrollHeight: 2400, scrollTop: 40, clientHeight: 600 },
    { scrollHeight: 2400, scrollTop: 200, clientHeight: 600 },
    undefined,
    false,
    true,
  );
  assert.deepEqual(outcome, { following: false, remember: true, loadEarlier: true });
});

test("programmatic scroll landing is ignored", () => {
  const outcome = resolveScrollOutcome(
    { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 },
    { scrollHeight: 2400, scrollTop: 1200, clientHeight: 600 },
    1800,
    true,
    false,
  );
  assert.equal(outcome, undefined);
});

test("content shrink while browsing history keeps follow paused", () => {
  const outcome = resolveScrollOutcome(
    { scrollHeight: 1600, scrollTop: 400, clientHeight: 600 },
    { scrollHeight: 2400, scrollTop: 500, clientHeight: 600 },
    undefined,
    false,
    false,
  );
  assert.deepEqual(outcome, { following: false, remember: true, loadEarlier: false });
});

test("downward wheel at the bottom resumes following even when scrollTop cannot advance", () => {
  assert.equal(resolveWheelFollow(-12, { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 }), undefined);
  assert.equal(resolveWheelFollow(-120, { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 }), false);
  assert.equal(resolveWheelFollow(-120, { scrollHeight: 600, scrollTop: 0, clientHeight: 600 }), undefined);
  assert.equal(resolveWheelFollow(120, { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 }), true);
  assert.equal(resolveWheelFollow(120, { scrollHeight: 2400, scrollTop: 1200, clientHeight: 600 }), undefined);
  assert.equal(resolveWheelFollow(0, { scrollHeight: 2400, scrollTop: 1800, clientHeight: 600 }), undefined);
});


test("a read anchor is not treated as user scrolling when Focus changes viewport width", () => {
  assert.equal(resolveScrollOutcome(
    { scrollHeight: 1600, scrollTop: 1000, clientHeight: 600, clientWidth: 1440 },
    { scrollHeight: 2500, scrollTop: 1420, clientHeight: 600, clientWidth: 318 },
    undefined,
    false,
    true,
  ), undefined);
});
