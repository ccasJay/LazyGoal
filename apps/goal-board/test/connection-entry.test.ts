import assert from "node:assert/strict";
import { test } from "node:test";
import { browserApi, readAccessToken, subscribeAccessToken } from "../src/api";

test("readAccessToken and browserApi.hasAccessToken follow location hash changes", () => {
  const listeners = new Set<() => void>();
  const previousWindow = (globalThis as { window?: unknown }).window;
  const mockWindow = {
    location: { hash: "" },
    addEventListener(type: string, listener: () => void) {
      if (type === "hashchange") listeners.add(listener);
    },
    removeEventListener(type: string, listener: () => void) {
      if (type === "hashchange") listeners.delete(listener);
    },
  };
  (globalThis as { window?: unknown }).window = mockWindow;
  try {
    assert.equal(readAccessToken(), "");
    assert.equal(browserApi.hasAccessToken, false);

    let notifications = 0;
    const unsubscribe = subscribeAccessToken(() => {
      notifications += 1;
    });

    mockWindow.location.hash = "#session-token-123";
    for (const listener of listeners) listener();

    assert.equal(readAccessToken(), "session-token-123");
    assert.equal(browserApi.hasAccessToken, true);
    assert.equal(notifications, 1);

    unsubscribe();
    mockWindow.location.hash = "#session-token-456";
    for (const listener of listeners) listener();
    assert.equal(notifications, 1);
  } finally {
    if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = previousWindow;
  }
});
