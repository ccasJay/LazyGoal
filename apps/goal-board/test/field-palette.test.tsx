import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "../src/components/ui/button";
import { Checkbox } from "../src/components/ui/checkbox";
import { Input } from "../src/components/ui/input";
import { NativeSelect } from "../src/components/ui/native-select";
import { RadioGroup, RadioGroupItem } from "../src/components/ui/radio-group";
import { Textarea } from "../src/components/ui/textarea";

test("可编辑表单采用独立的边缘令牌，不加深普通轮廓按钮或装饰线", async () => {
  const elements = [<Input />, <Textarea />, <NativeSelect />, <Checkbox />,
    <RadioGroup><RadioGroupItem value="a" /></RadioGroup>];
  for (const element of elements) {
    const markup = renderToStaticMarkup(element);
    assert.match(markup, /\bborder-field-border\b/);
    assert.match(markup, /disabled:border-input/);
  }
  assert.doesNotMatch(renderToStaticMarkup(<Button variant="outline">Back</Button>), /border-field-border/);
  const tokens = await readFile(new URL("../src/ui.css", import.meta.url), "utf8");
  assert.match(tokens, /--color-field-border:\s*var\(--field-border\)/);
  assert.match(tokens, /--color-border:\s*var\(--line\)/);
});

test("选中权限、回答选项说明和重名模型标识使用选中前景，不改变非选中说明", async () => {
  const css = await readFile(new URL("../src/style.css", import.meta.url), "utf8");
  for (const selector of [".permission-modes .permission-option.selected", ".permission-modes .permission-option.selected small",
    '.answer-option:has([data-state="checked"]) small', '.model-option:is([data-selected="true"], :hover):not([data-disabled="true"]) .model-option-main small']) {
    const block = css.slice(css.indexOf(selector + " {")).split("}")[0];
    assert.ok(css.includes(selector + " {") && block.includes("color: var(--accent-selected-ink)"), selector);
  }
  assert.match(css, /\.model-option-main small \{ color: var\(--muted\)/);
});
