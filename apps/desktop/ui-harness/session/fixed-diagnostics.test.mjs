import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PNG } from "pngjs";

test("fixed runner files the first error and verified screenshot separately for each spec", async t => {
  const artifacts = await mkdtemp(join(tmpdir(), "lg-fixed-report-"));
  t.after(() => rm(artifacts, { recursive: true, force: true }));
  const png = PNG.sync.write(new PNG({ width: 12, height: 10 }));
  let issued = 0;
  for (const spec of ["picker", "flow"]) {
    const wd = join(artifacts, "wdio", spec);
    await mkdir(wd, { recursive: true });
    const env = {
      UI_HARNESS_APP_BINARY: "/fixture/test-app", UI_HARNESS_ARTIFACTS: artifacts,
      UI_HARNESS_WDIO_LOGS: wd, UI_HARNESS_EMBEDDED_PORT: "12345",
      UI_HARNESS_RUNTIME_PATH: "/fixture/bin", UI_HARNESS_HOME: "/fixture/home",
      UI_HARNESS_PROJECT_FILE: "/fixture/directory.txt", UI_HARNESS_PRELOAD: "/fixture/preload.cjs",
      UI_HARNESS_SCENARIO: "/fixture/scenario.json", UI_HARNESS_SPEC: `/fixture/${spec}.spec.mjs`,
    };
    const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
    let config;
    try {
      Object.assign(process.env, env);
      ({ config } = await import(`../wdio.conf.mjs?spec=${spec}`));
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
    assert.equal(config.outputDir, wd);
    assert.equal(config.logLevel, "info");
    assert.deepEqual(config.reporters, ["spec"]);
    globalThis.browser = {
      async saveScreenshot(path) {
        issued++;
        if (spec === "flow") throw Error("WebDriver closed before capture");
        await writeFile(path, png);
        return png;
      },
      async execute() { return { width: 12, height: 10 }; },
    };
    try {
      const item = { parent: "desktop checks", title: spec };
      await config.afterTest(item, {}, {});
      await assert.rejects(stat(join(wd, "failure.json")), { code: "ENOENT" });
      await config.afterTest(item, {}, { error: Error("Original error\nFull detail") });
      await config.afterTest(item, {}, { error: Error("Later error") });
      const failure = JSON.parse(await readFile(join(wd, "failure.json"), "utf8"));
      assert.equal(failure.step, `desktop checks > ${spec}`);
      assert.equal(failure.message, "Original error\nFull detail");
      assert.ok(failure.stack.includes("Original error"));
      if (spec === "picker") {
        assert.equal(failure.screenshot, join(wd, "failure.png"));
        assert.deepEqual(await readFile(failure.screenshot), png);
      } else {
        assert.equal(failure.screenshot, undefined);
        assert.equal(failure.screenshotError, "WebDriver closed before capture");
      }
    } finally {
      delete globalThis.browser;
    }
  }
  assert.equal(issued, 2, "only the first failure in each spec receives a screenshot attempt");
});
