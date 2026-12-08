import assert from "node:assert/strict";
import { test } from "node:test";
import { createImeEnterGuard } from "../src/composer-keyboard";
import { resolveComposerKey } from "../src/session-controls";

const enter = { key: "Enter", shiftKey: false, isComposing: false };

test("only the selected Enter gesture sends, and holding that gesture does not resubmit", () => {
    assert.equal(resolveComposerKey(enter).kind, "submit");
    assert.equal(resolveComposerKey({ ...enter, shiftKey: true }).kind, "newline");
    assert.equal(resolveComposerKey({ ...enter, repeat: true }).kind, "suppress");
    for (const [shortcut, modifier, other] of [
        ["Meta+Enter", "metaKey", "ctrlKey"], ["Control+Enter", "ctrlKey", "metaKey"],
    ] as const) {
        assert.equal(resolveComposerKey({ ...enter, shortcut }).kind, "newline");
        assert.equal(resolveComposerKey({ ...enter, shortcut, [modifier]: true }).kind, "submit");
        assert.equal(resolveComposerKey({ ...enter, shortcut, [other]: true }).kind, "newline");
        assert.equal(resolveComposerKey({ ...enter, shortcut, [modifier]: true, shiftKey: true }).kind, "newline");
    }
});

test("IME owns Enter and legacy 229; a trailing commit Enter is guarded once", () => {
    const guard = createImeEnterGuard();
    const sendKey = (timeStamp: number, keyCode = 13, isComposing = false) =>
        guard.keyDown({ key: "Enter", keyCode, isComposing, timeStamp });
    assert.equal(sendKey(0, 229), "composing");
    assert.equal(resolveComposerKey({ ...enter, keyCode: 229 }).kind, "ignore");
    guard.start();
    assert.equal(sendKey(10), "composing");
    guard.end(11);
    guard.keyUp("Enter");
    assert.equal(sendKey(12), "normal");
    guard.start();
    guard.end(21);
    assert.equal(sendKey(22), "commit");
    guard.keyUp("Enter");
    assert.equal(sendKey(23), "normal");
    guard.start();
    guard.end(31);
    assert.equal(sendKey(300), "normal");
});
