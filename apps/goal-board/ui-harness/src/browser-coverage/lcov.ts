/**
 * 单个源码文件的 LCOV 覆盖事实。
 *
 * @remarks
 * 同一位置在多份报告中出现时取最大命中次数，而不是累加：覆盖判定只关心是否命中，
 * 重复运行 `coverage:ui` 不会因反复合入而抬高数字。
 */
export interface LcovFileCoverage {
  /** 行号 → 命中次数。 */
  readonly lines: Map<number, number>;
  /** `行,块,分支` 标识 → 命中次数。 */
  readonly branches: Map<string, number>;
  /** `起始行:名称` 标识 → 函数名称、起始行与命中次数。 */
  readonly functions: Map<string, { readonly name: string; readonly line: number; readonly hits: number }>;
}

/** 正在读取的一份文件记录。 */
interface PendingFile {
  readonly lines: Map<number, number>;
  readonly branches: Map<string, number>;
  readonly functions: { readonly name: string; readonly line: number; readonly hits: number }[];
  /** 按文件出现顺序记录的 `FNDA` 命中次数；与 `functions` 位置一一对应。 */
  readonly hits: number[];
}

function createPendingFile(): PendingFile {
  return { lines: new Map(), branches: new Map(), functions: [], hits: [] };
}

/** 把 `FNDA` 命中次数按位置合到对应的 `FN` 记录上。 */
function pairFunctionHits(pending: PendingFile): void {
  if (pending.hits.length !== pending.functions.length) return;
  for (let index = 0; index < pending.functions.length; index += 1) {
    const fn = pending.functions[index];
    const hits = pending.hits[index];
    if (fn === undefined || hits === undefined) continue;
    pending.functions[index] = { name: fn.name, line: fn.line, hits };
  }
}

function functionKey(line: number, name: string): string {
  return `${line}:${name}`;
}

/**
 * 合并 LCOV 时的选项。
 *
 * @remarks
 * Node 侧与浏览器侧的分支记录使用不同的分支编号，逐项合并会同一条分支重复计数；
 * `branchesOnlyWhenMissing` 让已有分支记录的文件保留原模型，只用新报告补齐尚无分支的文件。
 */
export interface LcovMergeOptions {
  /** 仅在目标文件没有任何分支记录时采用本次报告的分支。 */
  readonly branchesOnlyWhenMissing?: boolean;
}

/** 把一份已读完的文件记录并入累计结果。 */
function mergePending(
  files: Map<string, LcovFileCoverage>,
  key: string,
  pending: PendingFile,
  options: LcovMergeOptions,
): void {
  let target = files.get(key);
  if (target === undefined) {
    target = { lines: new Map(), branches: new Map(), functions: new Map() };
    files.set(key, target);
  }
  for (const [line, hits] of pending.lines) {
    target.lines.set(line, Math.max(target.lines.get(line) ?? 0, hits));
  }
  if (options.branchesOnlyWhenMissing !== true || target.branches.size === 0) {
    for (const [branch, taken] of pending.branches) {
      target.branches.set(branch, Math.max(target.branches.get(branch) ?? 0, taken));
    }
  }
  for (const fn of pending.functions) {
    const identifier = functionKey(fn.line, fn.name);
    const existing = target.functions.get(identifier);
    target.functions.set(identifier, existing === undefined
      ? fn
      : { name: fn.name, line: fn.line, hits: Math.max(existing.hits, fn.hits) });
  }
}

/**
 * 读取 LCOV 文本并并入累计结果。
 *
 * @param files - 累计结果，键为报告中的 `SF:` 路径。
 * @param text - 待读取的 LCOV 文本。
 * @param normalizeKey - 把 `SF:` 路径转换成报告使用的统一形式。
 * @param options - 分支合并策略。
 */
export function mergeLcovText(
  files: Map<string, LcovFileCoverage>,
  text: string,
  normalizeKey: (key: string) => string,
  options: LcovMergeOptions = {},
): void {
  let currentKey: string | undefined;
  let current = createPendingFile();
  const commit = (): void => {
    if (currentKey !== undefined) {
      pairFunctionHits(current);
      mergePending(files, normalizeKey(currentKey), current, options);
    }
    currentKey = undefined;
    current = createPendingFile();
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("SF:")) {
      commit();
      currentKey = line.slice(3);
    } else if (line === "end_of_record") {
      commit();
    } else if (currentKey === undefined) {
      continue;
    } else if (line.startsWith("DA:")) {
      const [linePart, hitsPart] = line.slice(3).split(",");
      const lineNumber = Number(linePart);
      const hits = Number(hitsPart);
      if (Number.isInteger(lineNumber) && Number.isFinite(hits)) {
        current.lines.set(lineNumber, (current.lines.get(lineNumber) ?? 0) + hits);
      }
    } else if (line.startsWith("BRDA:")) {
      const [lineNumber, block, branch, taken] = line.slice(5).split(",");
      const count = taken === "-" ? 0 : Number(taken);
      if (lineNumber !== undefined && block !== undefined && branch !== undefined && Number.isFinite(count)) {
        const branchKey = `${lineNumber},${block},${branch}`;
        current.branches.set(branchKey, (current.branches.get(branchKey) ?? 0) + count);
      }
    } else if (line.startsWith("FN:")) {
      const separator = line.indexOf(",");
      const name = line.slice(separator + 1);
      const startLine = Number(line.slice(3, separator));
      if (separator > 0 && name.length > 0 && Number.isInteger(startLine)) {
        current.functions.push({ name, line: startLine, hits: 0 });
      }
    } else if (line.startsWith("FNDA:")) {
      const separator = line.indexOf(",");
      const hits = Number(line.slice(5, separator));
      if (separator > 0 && Number.isFinite(hits)) {
        current.hits.push(hits);
      }
    }
  }
  commit();
}

function compareBranches(
  a: readonly [string, number],
  b: readonly [string, number],
): number {
  const left = a[0].split(",").map(Number);
  const right = b[0].split(",").map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * 把累计覆盖事实渲染成 LCOV 文本。
 *
 * @param files - 待渲染的文件覆盖事实。
 * @returns 文件按路径排序、汇总计数重新计算的 LCOV 文本。
 */
export function renderLcov(files: Map<string, LcovFileCoverage>): string {
  const blocks: string[] = [];
  for (const key of [...files.keys()].sort()) {
    const file = files.get(key);
    if (file === undefined) continue;
    const functions = [...file.functions.values()]
      .sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));
    const lines = [...file.lines.entries()].sort((a, b) => a[0] - b[0]);
    const branches = [...file.branches.entries()].sort(compareBranches);
    const block = ["TN:", `SF:${key}`];
    for (const fn of functions) block.push(`FN:${fn.line},${fn.name}`);
    for (const fn of functions) block.push(`FNDA:${fn.hits},${fn.name}`);
    block.push(`FNF:${functions.length}`, `FNH:${functions.filter(fn => fn.hits > 0).length}`);
    for (const [line, hits] of lines) block.push(`DA:${line},${hits}`);
    block.push(`LF:${lines.length}`, `LH:${lines.filter(([, hits]) => hits > 0).length}`);
    for (const [branch, taken] of branches) block.push(`BRDA:${branch},${taken}`);
    block.push(`BRF:${branches.length}`, `BRH:${branches.filter(([, taken]) => taken > 0).length}`);
    block.push("end_of_record");
    blocks.push(block.join("\n"));
  }
  return `${blocks.join("\n")}\n`;
}
