import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FileTree, type useFileTree } from "../src/files/FileTree";

Object.assign(globalThis, { React });

test("切换文档只更新导航的当前项，两行仍可分别激活", () => {
  const names = ["slow.ts", "fast.ts"];
  const opened: string[] = [];
  const tree: ReturnType<typeof useFileTree> = {
    pages: new Map([["", { entries: names.map(path => ({ kind: "file" as const, path, name: path })) }]]),
    expanded: new Set(), expand: () => {}, load: async () => {},
  };
  for (const current of names) {
    const rendered = FileTree({ tree, selected: current, onChoose: path => opened.push(path) });
    const navigation = React.Children.toArray(rendered.props.children)[0] as React.ReactElement<{
      selectionMode: string; children: React.ReactElement<{ id: string; onAction: () => void }>[];
    }>;
    // React Aria 的 toggle 单选在已有 selected key 后改成选择动作，不再激活其他行。
    assert.equal(navigation.props.selectionMode, "none");
    const next = names.find(name => name !== current)!;
    navigation.props.children.find(row => row.props.id === next)!.props.onAction();
    const html = renderToStaticMarkup(rendered);
    assert.match(html, new RegExp('aria-current="location"[^>]*>' + current.replace(".", "\\.") + '<'));
    assert.equal((html.match(/aria-current="location"/g) ?? []).length, 1);
  }
  assert.deepEqual(opened, ["fast.ts", "slow.ts"]);
});
