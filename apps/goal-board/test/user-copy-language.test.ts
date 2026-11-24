import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout,
    clearTimeout,
  };
}

const srcRoot = join(import.meta.dirname, "..", "src");

async function listSources(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listSources(path) : (/\.(tsx|ts)$/.test(entry.name) ? [path] : []);
  }));
  return files.flat();
}

/**
 * 剥离注释后检测字符串字面量中的 CJK 用户文案。
 *
 * @remarks
 * 仓库允许中文 TSDoc 注释；本检查只拦截会到达用户眼前的文案，
 * 因此先剥离块注释与行注释（保留协议前缀 `://`），再扫描其余内容。
 */
function stripComments(source: string): string {
  const placeholder = "\u0000SLASHSLASH\u0000";
  const guarded = source.replaceAll("://", placeholder);
  const withoutBlocks = guarded.replace(/\/\*[\s\S]*?\*\//g, "");
  const withoutLines = withoutBlocks.split("\n").map((line) => line.replace(/^\s*\/\/.*$/, "").replace(/(?<!:)\/\/.*$/, "")).join("\n");
  return withoutLines.replaceAll(placeholder, "://");
}

test("user-facing copy in goal-board src contains no CJK text", async () => {
  const files = await listSources(srcRoot);
  assert.ok(files.length > 10, "expected to scan the whole src tree");
  const offenders: string[] = [];
  for (const file of files) {
    const content = stripComments(await readFile(file, "utf8"));
    if (/[\u4e00-\u9fff]/.test(content)) offenders.push(file);
  }
  assert.deepEqual(offenders, []);
});

test("session status and recovery copy avoids internal Worker and Runtime jargon", async () => {
  const { RunRecoveryRow } = await import("../src/components/RunRecoveryControls");
  const recoveryRowHtml = renderToStaticMarkup(React.createElement(RunRecoveryRow, {
    resume: { available: true },
    busy: false,
    modelLabel: "GPT-4o",
    onResume: () => {},
  }));
  assert.doesNotMatch(recoveryRowHtml, /\b(Worker|Runtime)\b/i);
  assert.match(recoveryRowHtml, /This Goal has not started yet\./);

  const [goalSessionSource, recoveryControlsSource] = await Promise.all([
    readFile(join(srcRoot, "components", "GoalSession.tsx"), "utf8"),
    readFile(join(srcRoot, "components", "RunRecoveryControls.tsx"), "utf8"),
  ]);
  for (const source of [stripComments(goalSessionSource), stripComments(recoveryControlsSource)]) {
    assert.doesNotMatch(source, /"[^"]*\b(Worker|Runtime)\b[^"]*"/);
    assert.doesNotMatch(source, />\s*[^<{]*\b(Worker|Runtime)\b[^<{]*</);
  }
});
