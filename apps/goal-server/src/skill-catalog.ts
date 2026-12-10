import { createHash } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { join } from "node:path";
import { listBoundedDirectories, readGoalText, type BoundGoalFileRoot } from "../../../packages/browser/src/index";
import type { SkillSelection } from "../../../packages/runtime/src/index";

type Scope = "global" | "project";
type Metadata = SkillSelection & { readonly name: string; readonly description: string; readonly scope: Scope };
type Library = { readonly scope: Scope; readonly root: BoundGoalFileRoot; readonly directory: string };
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_BYTES = 32 * 1024;
const MAX_SKILLS_PER_SCOPE = 64;

/** 只接受前导 YAML 中的文字名称和描述，不解释标签、对象、工具声明或可执行字段。 */
function metadata(source: string): { name: string; description: string; body: string } | undefined {
    const lines = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
    if (lines[0] !== "---") return undefined;
    const stop = lines.indexOf("---", 1);
    if (stop < 1 || stop > 64) return undefined;
    const header = lines.slice(1, stop);
    function scalar(key: string): string | undefined {
        const indexes = header.flatMap((line, index) => line.startsWith(key + ":") ? [index] : []);
        if (indexes.length !== 1) return undefined;
        const i = indexes[0]!;
        let value = header[i]!.slice(key.length + 1).trim();
        if (/^[>|][-+]?$/.test(value)) {
            const parts: string[] = [];
            for (let n = i + 1; n < header.length && /^\s/.test(header[n]!); n++) parts.push(header[n]!.trim());
            value = parts.join(" ").trim();
        } else if (value.startsWith('"')) {
            try { const decoded: unknown = JSON.parse(value); if (typeof decoded !== "string") return undefined; value = decoded; }
            catch { return undefined; }
        } else if (value.startsWith("'") && value.endsWith("'")) {
            value = value.slice(1, -1).replace(/''/g, "'");
        }
        return value;
    }
    const name = scalar("name"), description = scalar("description"), body = lines.slice(stop + 1).join("\n").trim();
    if (!name || name.length > 64 || !slug.test(name) || !description || description.length > 1024 || !body) return undefined;
    return { name, description, body };
}

async function bindLibrary(scope: Scope, path: string | null): Promise<Library | undefined> {
    if (!path || !(await lstat(path).catch(() => undefined))?.isDirectory()) return undefined;
    // 只规范化宿主配置的 Home（macOS /var 等系统别名）。项目根由宿主绑定，不允许重定向。
    const base = scope === "global" ? await realpath(path).catch(() => undefined) : path;
    if (!base || await realpath(base).catch(() => undefined) !== base) return undefined;
    const stats = await lstat(base, { bigint: true }).catch(() => undefined);
    if (!stats?.isDirectory()) return undefined;
    return { scope, root: { path: base, dev: stats.dev, ino: stats.ino },
        directory: scope === "global" ? "skills" : ".agents/skills" };
}

async function entry(library: Library, name: string) {
    if (name.length > 64 || !slug.test(name)) return undefined;
    const source = await readGoalText(library.root, join(library.directory, name, "SKILL.md"), MAX_BYTES).catch(() => undefined);
    if (source === undefined) return undefined;
    const parsed = metadata(source);
    if (!parsed || parsed.name !== name) return undefined;
    const info: Metadata = { id: library.scope + ":" + name, name, scope: library.scope, description: parsed.description,
        version: createHash("sha256").update(source).digest("hex") };
    return { info, body: parsed.body };
}

/** 列出限定的两处库，只向调用者返回元数据；无效、越界及格式不符的条目不参与发现。 */
export async function listRuntimeSkills(home: string, executionRoot: string | null): Promise<Metadata[]> {
    const libs = await Promise.all([bindLibrary("global", home), bindLibrary("project", executionRoot)]);
    const result: Metadata[] = [];
    for (const library of libs) {
        if (!library) continue;
        const names = await listBoundedDirectories(library.root, library.directory, 256).catch(() => []);
        for (const name of names.filter(name => slug.test(name)).slice(0, MAX_SKILLS_PER_SCOPE)) {
            const record = await entry(library, name);
            if (record) result.push(record.info);
        }
    }
    return result;
}

/** 按显示过的稳定 ID 和内容摘要重新打开同一来源；不接受路径或其他版本。 */
export async function loadRuntimeSkill(home: string, executionRoot: string | null, selection: SkillSelection) {
    const match = /^(global|project):([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(selection.id);
    if (!match) return undefined;
    const scope = match[1] as Scope;
    const library = await bindLibrary(scope, scope === "global" ? home : executionRoot);
    const found = library && await entry(library, match[2]!);
    return found?.info.version === selection.version ? found : undefined;
}
