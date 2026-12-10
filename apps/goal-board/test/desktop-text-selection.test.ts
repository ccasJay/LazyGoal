import assert from "node:assert/strict";
import { test } from "node:test";
import { handleDesktopSelectAll } from "../src/desktop-text-selection";

type Control = "shell" | "content" | "native" | "editable";
function element(kind: Control, content?: Element): Element {
  const node = {
    nodeType: 1,
    isContentEditable: kind === "editable",
    closest(selector: string) {
      if (selector === "input, textarea, [data-selection-native]") return kind === "native" ? node : null;
      return kind === "content" ? node : content ?? null;
    },
  };
  return node as unknown as Element;
}

function fixture(focused: Element, { root = false, anchor, end }: { root?: boolean; anchor?: Element; end?: Element } = {}) {
  const selected: Element[] = [];
  const text = (parent: Element | undefined) => parent === undefined ? null : { nodeType: 3, parentElement: parent };
  const doc = {
    activeElement: focused,
    body: root ? focused : element("shell"),
    getSelection: () => ({
      anchorNode: text(anchor), focusNode: text(end),
      selectAllChildren: (target: Element) => selected.push(target),
    }),
  } as unknown as Document;
  const key = (overrides: Partial<KeyboardEvent> = {}) => {
    let prevented = false;
    handleDesktopSelectAll(doc, {
      key: "a", metaKey: true, ctrlKey: false, shiftKey: false, altKey: false, isComposing: false,
      defaultPrevented: false, preventDefault: () => { prevented = true; },
      ...overrides,
    } as KeyboardEvent);
    return prevented;
  };
  return { key, selected };
}

test("desktop select all never expands from the shell to the document", () => {
  const content = element("content");
  const f = fixture(element("shell"), { anchor: content, end: content });
  assert.equal(f.key(), true);
  assert.deepEqual(f.selected, []);
});

test("Meta+A and Ctrl+A limit selection to the focused content", () => {
  const block = element("content");
  const f = fixture(element("shell", block));
  assert.equal(f.key(), true);
  assert.equal(f.key({ metaKey: false, ctrlKey: true }), true);
  assert.deepEqual(f.selected, [block, block]);
});

test("a text selection provides a scope only if both ends are in the same content", () => {
  const block = element("content");
  const same = fixture(element("shell"), { root: true, anchor: block, end: block });
  assert.equal(same.key(), true);
  assert.deepEqual(same.selected, [block]);
  const split = fixture(element("shell"), { root: true, anchor: block, end: element("content") });
  assert.equal(split.key(), true);
  assert.deepEqual(split.selected, []);
});

test("inputs, code editors, and editable content retain their own selection commands", () => {
  for (const kind of ["native", "editable"] as const) {
    const f = fixture(element(kind, element("content")));
    assert.equal(f.key(), false);
    assert.deepEqual(f.selected, []);
  }
});

test("child-consumed, IME, shifted, and unrelated shortcuts are not affected", () => {
  const f = fixture(element("shell"));
  for (const event of [
    { defaultPrevented: true }, { isComposing: true }, { shiftKey: true }, { altKey: true },
    { metaKey: false }, { ctrlKey: true }, { key: "c" },
  ]) assert.equal(f.key(event), false);
  assert.deepEqual(f.selected, []);
});
