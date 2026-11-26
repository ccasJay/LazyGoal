import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ARCHITECTURE_MAX_ZOOM,
  ARCHITECTURE_MIN_ZOOM,
  architectureViewPreferenceCookieName,
  decodeArchitectureViewState,
  encodeArchitectureViewState,
  type ArchitectureViewState,
} from "../src/archviewer/architecture-view-state";

const state: ArchitectureViewState = {
  scopeId: "packages/runtime",
  selection: { kind: "connection", key: "packages/runtime/src/a.ts->packages/runtime/src/b.ts" },
  zoom: 1.2,
  showArrows: false,
  scrollLeft: 240,
  scrollTop: 180,
};

test("浏览记录编码后可以完整解码", () => {
  assert.deepEqual(decodeArchitectureViewState(encodeArchitectureViewState(state)), {
    kind: "valid",
    value: state,
  });
  const overview: ArchitectureViewState = {
    scopeId: null,
    selection: null,
    zoom: 1,
    showArrows: true,
    scrollLeft: 0,
    scrollTop: 0,
  };
  assert.deepEqual(decodeArchitectureViewState(encodeArchitectureViewState(overview)), {
    kind: "valid",
    value: overview,
  });
  const nodeSelection: ArchitectureViewState = { ...state, selection: { kind: "node", nodeId: "apps" } };
  assert.deepEqual(decodeArchitectureViewState(encodeArchitectureViewState(nodeSelection)), {
    kind: "valid",
    value: nodeSelection,
  });
});

test("缺失、不可解析与字段不合法分别报告", () => {
  assert.deepEqual(decodeArchitectureViewState(undefined), { kind: "absent" });
  assert.deepEqual(decodeArchitectureViewState(""), { kind: "absent" });
  assert.deepEqual(decodeArchitectureViewState("%7Bbroken"), { kind: "invalid", reason: "unreadable" });
  const encode = (value: unknown) => encodeURIComponent(JSON.stringify(value));
  assert.deepEqual(decodeArchitectureViewState(encode([state])), { kind: "invalid", reason: "not-an-object" });
  assert.deepEqual(decodeArchitectureViewState(encode({ ...state, scopeId: "" })), {
    kind: "invalid",
    reason: "scope",
  });
  assert.deepEqual(decodeArchitectureViewState(encode({ ...state, selection: { kind: "node" } })), {
    kind: "invalid",
    reason: "selection",
  });
  assert.deepEqual(decodeArchitectureViewState(encode({ ...state, selection: { kind: "edge" } })), {
    kind: "invalid",
    reason: "selection",
  });
  assert.deepEqual(decodeArchitectureViewState(encode({ ...state, showArrows: "yes" })), {
    kind: "invalid",
    reason: "show-arrows",
  });
});

test("缩放与滚动偏移越界时整份记录无效", () => {
  const encode = (value: unknown) => encodeURIComponent(JSON.stringify(value));
  for (const zoom of [
    ARCHITECTURE_MIN_ZOOM - 0.1,
    ARCHITECTURE_MAX_ZOOM + 0.1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ]) {
    assert.deepEqual(decodeArchitectureViewState(encode({ ...state, zoom })), {
      kind: "invalid",
      reason: "zoom",
    });
  }
  for (const scroll of [{ scrollLeft: -1 }, { scrollTop: -1 }, { scrollLeft: "10" }, { scrollTop: Number.NaN }]) {
    assert.deepEqual(decodeArchitectureViewState(encode({ ...state, ...scroll })), {
      kind: "invalid",
      reason: "scroll",
    });
  }
  assert.deepEqual(
    decodeArchitectureViewState(encode({ ...state, zoom: ARCHITECTURE_MIN_ZOOM })),
    { kind: "valid", value: { ...state, zoom: ARCHITECTURE_MIN_ZOOM } },
  );
  assert.deepEqual(
    decodeArchitectureViewState(encode({ ...state, zoom: ARCHITECTURE_MAX_ZOOM })),
    { kind: "valid", value: { ...state, zoom: ARCHITECTURE_MAX_ZOOM } },
  );
});

test("浏览记录 Cookie 名称只包含稳定短键并按工作区隔离", () => {
  const name = architectureViewPreferenceCookieName("/Users/example/private/repo");
  assert.doesNotMatch(name, /Users|private|repo/);
  assert.match(name, /^lazygoal_archviewer_[a-z0-9]+$/);
  assert.equal(
    architectureViewPreferenceCookieName("/repo/one"),
    architectureViewPreferenceCookieName("/repo/one"),
  );
  assert.notEqual(
    architectureViewPreferenceCookieName("/repo/one"),
    architectureViewPreferenceCookieName("/repo/two"),
  );
});
