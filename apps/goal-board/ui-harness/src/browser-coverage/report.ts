import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { isAbsolute, dirname, join, relative, resolve, sep } from "node:path";
import { createRequire } from "node:module";
import v8ToIstanbul from "v8-to-istanbul";
import { mergeLcovText, renderLcov, type LcovFileCoverage } from "./lcov";

const require = createRequire(import.meta.url);
const { createCoverageMap } = require("istanbul-lib-coverage") as typeof import("istanbul-lib-coverage");

/** Playwright `stopJSCoverage()` 记录中的单脚本条目。 */
interface RawCoverageEntry {
  url: string;
  source?: string;
  functions: {
    functionName: string;
    isBlockCoverage: boolean;
    ranges: { startOffset: number; endOffset: number; count: number }[];
  }[];
}

const goalBoardRoot = resolve(import.meta.dirname, "../../..");
const repoRoot = resolve(goalBoardRoot, "../..");
const distDir = join(repoRoot, "target/ui-coverage/dist");
// 采集中间物故意放在 target/coverage 之外：CRAP 会递归读取那里所有 lcov.info，
// 中间报告一旦落在同一棵树就会覆盖同名文件的合并结果。
const baselinePath = join(repoRoot, "target/ui-coverage/node/lcov.info");
const rawDir = join(repoRoot, "target/ui-coverage/browser/raw");
const istanbulDir = join(repoRoot, "target/ui-coverage/browser/istanbul");
const nycDir = join(repoRoot, "target/ui-coverage/browser/nyc");
const browserLcovDir = join(repoRoot, "target/ui-coverage/browser/lcov");
const reportPath = join(repoRoot, "target/coverage/typescript/apps__goal-board/lcov.info");
const sourcePrefix = join(goalBoardRoot, "src") + sep;

function toPosix(value: string): string {
  return value.split(sep).join("/");
}

/** 把报告中的 `SF:` 路径统一成仓库相对形式。 */
function normalizeReportKey(key: string): string {
  const trimmed = key.trim();
  if (isAbsolute(trimmed)) return toPosix(relative(repoRoot, trimmed));
  if (trimmed.startsWith("apps/")) return toPosix(trimmed);
  return toPosix(join("apps/goal-board", trimmed));
}

/** 把 source map 解析出的文件路径收窄到 Goal Board 的 TypeScript 源码。 */
function normalizeSourcePath(file: string): string | undefined {
  const absolute = resolve(goalBoardRoot, file);
  if (!absolute.startsWith(sourcePrefix)) return undefined;
  if (!absolute.endsWith(".ts") && !absolute.endsWith(".tsx")) return undefined;
  return toPosix(relative(repoRoot, absolute));
}

/** 把页面脚本 URL 解析为 `target/ui-coverage/dist` 下的本地文件。 */
function localScriptPath(rawUrl: string): string | undefined {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:") return undefined;
  const pathname = decodeURIComponent(url.pathname);
  if (!pathname.endsWith(".js")) return undefined;
  const local = resolve(distDir, `.${pathname}`);
  if (!local.startsWith(distDir + sep)) return undefined;
  return existsSync(local) ? local : undefined;
}

/** 用 Playwright 记录与构建产物的 source map 生成单场景 Istanbul JSON。 */
async function convertScenario(fileName: string): Promise<string[]> {
  const text = await readFile(join(rawDir, fileName), "utf8");
  const entries = JSON.parse(text) as RawCoverageEntry[];
  if (!Array.isArray(entries)) {
    throw new Error(`invalid_coverage_record: ${fileName}`);
  }
  const map: Record<string, unknown> = {};
  for (const entry of entries) {
    const scriptPath = localScriptPath(entry.url);
    if (scriptPath === undefined) continue;
    const converter = v8ToIstanbul(scriptPath, 0, {
      source: entry.source ?? await readFile(scriptPath, "utf8"),
    });
    await converter.load();
    converter.applyCoverage(entry.functions);
    for (const [file, coverage] of Object.entries(converter.toIstanbul())) {
      const key = normalizeSourcePath(file);
      if (key !== undefined) map[key] = coverage;
    }
  }
  await writeFile(join(istanbulDir, fileName), JSON.stringify(map));
  return Object.keys(map);
}

function runNyc(args: readonly string[]): void {
  const result = spawnSync(
    process.execPath,
    [join(goalBoardRoot, "node_modules/nyc/bin/nyc.js"), ...args],
    { cwd: repoRoot, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`nyc ${args[0] ?? ""} failed:\n${result.stderr || result.stdout}`);
  }
}

/** 按场景名顺序合并 Istanbul JSON；顺序固定，避免合并结果随目录枚举顺序漂移。 */
async function mergeScenarios(scenarios: readonly string[]): Promise<void> {
  const merged = createCoverageMap({});
  for (const scenario of scenarios) {
    const data = JSON.parse(await readFile(join(istanbulDir, scenario), "utf8"));
    merged.merge(data);
  }
  await writeFile(join(nycDir, "coverage.json"), JSON.stringify(merged.toJSON()));
}

/** 合并各场景并用 nyc 导出浏览器 LCOV。 */
async function writeBrowserLcov(scenarios: readonly string[]): Promise<string> {
  await rm(nycDir, { recursive: true, force: true });
  await rm(browserLcovDir, { recursive: true, force: true });
  await mkdir(nycDir, { recursive: true });
  await mkdir(browserLcovDir, { recursive: true });
  await mergeScenarios(scenarios);
  runNyc([
    "report",
    "--temp-dir", nycDir,
    "--reporter=lcovonly",
    "--report-dir", browserLcovDir,
    "--cwd", repoRoot,
  ]);
  return join(browserLcovDir, "lcov.info");
}

/**
 * 用 Node 基线与本轮浏览器覆盖率重建 Goal Board 的 LCOV 报告。
 *
 * @throws 覆盖率记录、Node 基线或带 source map 的产物缺失时抛出。
 */
async function main(): Promise<void> {
  if (!existsSync(baselinePath)) {
    throw new Error(`node_coverage_baseline_missing: ${baselinePath}. Run "npm run coverage:node" first.`);
  }
  if (!existsSync(rawDir)) {
    throw new Error(`coverage_records_missing: ${rawDir}. Run "npm run coverage:ui:collect" first.`);
  }
  if (!existsSync(join(distDir, "index.html"))) {
    throw new Error(`coverage_dist_not_built: ${distDir}. Run "npm run build:coverage" first.`);
  }
  await rm(istanbulDir, { recursive: true, force: true });
  await mkdir(istanbulDir, { recursive: true });

  const scenarios = (await readdir(rawDir)).filter(name => name.endsWith(".json")).sort();
  for (const scenario of scenarios) {
    const files = await convertScenario(scenario);
    process.stdout.write(`${scenario}: ${files.length} source files\n`);
  }

  const browserLcov = await writeBrowserLcov(scenarios);
  const files = new Map<string, LcovFileCoverage>();
  mergeLcovText(files, await readFile(baselinePath, "utf8"), normalizeReportKey);
  mergeLcovText(files, await readFile(browserLcov, "utf8"), normalizeReportKey, {
    branchesOnlyWhenMissing: true,
  });
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(reportPath, renderLcov(files));
  process.stdout.write(`merged ${files.size} files into ${reportPath}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
