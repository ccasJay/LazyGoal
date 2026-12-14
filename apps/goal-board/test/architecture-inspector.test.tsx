import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

test("架构详情默认收起，工具栏入口关联已隐藏的抽屉", async () => {
  const [{ ArchitectureWorkspace }, { goalArchitectureApi }, { TooltipProvider }] = await Promise.all([
    import("../src/archviewer/ArchitectureWorkspace"),
    import("../src/archviewer/goal-architecture"),
    import("../src/components/ui/tooltip"),
  ]);
  const html = renderToStaticMarkup(
    <TooltipProvider>
      <ArchitectureWorkspace
        graph={{ sourceRevision: "fixture", components: [], files: [], dependencies: [] }}
        api={goalArchitectureApi("project", "goal")}
        onRefresh={() => {}}
        onOpenSource={() => {}}
      />
    </TooltipProvider>,
  );

  const trigger = html.match(/<button[^>]*aria-label="Show architecture details"[^>]*>/)?.[0];
  assert.ok(trigger);
  assert.match(trigger, /aria-expanded="false"/);
  const target = trigger.match(/aria-controls="([^"]+)"/)?.[1];
  assert.ok(target);
  const drawer = html.match(/<aside[^>]*>/)?.[0];
  assert.ok(drawer);
  assert.ok(drawer.includes(`id="${target}"`));
  assert.match(drawer, /\shidden=""/);
});
