import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { runGoalBoardCoverage } from "../src/browser-coverage/coverage";

/**
 * 从一个空目录运行完整入口，并返回该目录的合并报告。
 */
async function collectIntoEmptyDirectory(): Promise<{
  readonly root: string;
  readonly lcov: string;
  readonly cleanup: () => Promise<void>;
}> {
  const root = await mkdtemp(join(tmpdir(), "lazygoal-goal-board-coverage-"));
  const cleanup = () => rm(root, { recursive: true, force: true });
  const result = await runGoalBoardCoverage({ outputRoot: root });
  assert.equal(result.ok, true, result.ok ? "" : `${result.stage}: ${result.error}`);
  return {
    root,
    lcov: await readFile(join(root, "lcov.info"), "utf8"),
    cleanup,
  };
}

test("coverage entry builds a merged report from two empty output directories", { timeout: 1_200_000 }, async () => {
  const first = await collectIntoEmptyDirectory();
  let second;
  try {
    assert.match(first.lcov, /^SF:apps\/goal-board\/src\/.+$/m);

    const rawRecords = await readdir(join(first.root, "browser", "raw"));
    assert.ok(rawRecords.length > 0, "browser scenarios recorded raw coverage");
    const browserLcov = await readFile(
      join(first.root, "browser", "lcov", "lcov.info"),
      "utf8",
    );
    assert.match(browserLcov, /^SF:apps\/goal-board\/src\/.+$/m);
    assert.match(browserLcov, /^DA:\d+,[1-9]\d*$/m, "browser scenarios executed source lines");

    second = await collectIntoEmptyDirectory();
    assert.match(second.lcov, /^SF:apps\/goal-board\/src\/.+$/m);
    assert.notEqual(second.root, first.root);
    assert.equal(
      await readFile(join(first.root, "lcov.info"), "utf8"),
      first.lcov,
      "the second run does not rewrite the first output directory",
    );
  } finally {
    await first.cleanup();
    await second?.cleanup();
  }
});
