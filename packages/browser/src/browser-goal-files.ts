import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { Hono, type Context } from "hono";
import type { BrowserGoalDirectoryPage, BrowserGoalFileText, BrowserGoalFunctionSource } from "../../web-contracts/src/index";
import { hashSource } from "./archviewer/source-fingerprint";
import { checkRelativePath, GoalFileError, listGoalDirectory, readGoalText } from "./goal-file-reader";

/** 由宿主重新核对项目登记与 Goal 冻结执行根；绝对根仅留在服务端。 */
export type GoalFileRoot = { readonly ok: true; readonly root: string }
    | { readonly ok: false; readonly error: "goal_not_found" | "goal_root_unmounted" | "goal_root_unassigned" | "goal_root_missing" | "file_access_denied" };

const statusByRootError = { goal_not_found: 404, goal_root_unmounted: 403, goal_root_unassigned: 503, goal_root_missing: 503, file_access_denied: 403 } as const;

/**
 * 为一个已打开 Desktop 项目构建按 Goal 授权的只读查询，并向同一实例的架构扫描提供签发器。
 * @remarks 不挂载到通用 Web；宿主的 bearer 校验与项目所有权检查先于此入口。凭据不保存正文或宿主绝对路径，
 * 不跨 Goal、目录、根节点或实例复用。响应不缓存，返回前再次检查当前权限。
 * @example
 * ```ts
 * const files = createBrowserGoalFiles(readCurrentGoalRoot);
 * projectApp.route("/api", files.routes);
 * ```
 */
export function createBrowserGoalFiles(resolveRoot: (goalId: string) => Promise<GoalFileRoot>) {
    const key = randomBytes(32);
    const scopeFor = async (goalId: string) => {
        const source = await resolveRoot(goalId);
        if (!source.ok) throw new GoalFileError(source.error, statusByRootError[source.error]);
        const root = source.root;
        const info = await lstat(root, { bigint: true }).catch(() => undefined);
        if (info === undefined || !info.isDirectory()) throw new GoalFileError("goal_root_missing", 503);
        if (await realpath(root) !== root) throw new GoalFileError("file_access_denied", 403);
        return { root: { path: root, dev: info.dev, ino: info.ino }, scope: JSON.stringify([goalId, root, String(info.dev), String(info.ino)]) };
    };
    const signature = (scope: string, kind: string, path: string, body: string) =>
        createHmac("sha256", key).update(JSON.stringify([scope, kind, path, body])).digest("base64url");
    const pack = (scope: string, kind: string, path: string, value: unknown) => {
        const body = Buffer.from(JSON.stringify(value)).toString("base64url");
        return body + "." + signature(scope, kind, path, body);
    };
    const unpack = (scope: string, kind: string, path: string, token: string): unknown => {
        if (token.length > 1024) return undefined;
        const [body, sig, extra] = token.split(".");
        if (!body || !sig || extra !== undefined) return undefined;
        const expected = Buffer.from(signature(scope, kind, path, body)), given = Buffer.from(sig);
        if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
        return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    };
    const functionAnchors = async (goalId: string, scanRoot: string) => {
        const source = await scopeFor(goalId).catch(() => undefined);
        if (source === undefined || source.root.path !== scanRoot) return undefined;
        return (path: string, hash: string, identity: string, line: number) => {
            try { checkRelativePath(path, false); } catch { return undefined; }
            return pack(source.scope, "function", path, [hash, line, createHash("sha256").update(identity).digest("hex")]);
        };
    };

    const routes = new Hono();
    const base = "/goals/:goalId/files/";
    const read = async (context: Context, kind: "directory" | "text" | "function") => {
        context.header("Cache-Control", "no-store");
        if (context.req.method !== "GET") return context.json({ error: "method_not_allowed" }, 405);
        try {
            const { goalId } = context.req.param();
            const query = new URL(context.req.url).searchParams;
            const allowed = kind === "directory" ? ["path", "limit", "cursor"] : kind === "function" ? ["path", "anchor"] : ["path"];
            if (!goalId || !/^[A-Za-z0-9_-]{1,128}$/.test(goalId)
                || [...query.keys()].some(name => !allowed.includes(name) || query.getAll(name).length !== 1)) {
                throw new GoalFileError("invalid_file_request", 400);
            }
            const path = query.get("path") ?? "";
            checkRelativePath(path, kind === "directory");
            const { root, scope } = await scopeFor(goalId);
            let result: BrowserGoalDirectoryPage | BrowserGoalFileText | BrowserGoalFunctionSource;
            if (kind === "directory") {
                const rawLimit = query.get("limit") ?? "100";
                if (!/^[1-9]\d{0,2}$/.test(rawLimit) || Number(rawLimit) > 200) throw new GoalFileError("invalid_file_request", 400);
                const limit = Number(rawLimit);
                const { entries, version } = await listGoalDirectory(root, path);
                let offset = 0;
                const cursor = query.get("cursor");
                if (cursor !== null) {
                    const value = unpack(scope, kind, path, cursor);
                    if (!Array.isArray(value) || value[0] !== version || !Number.isSafeInteger(value[1]) || value[1] <= 0 || value[1] >= entries.length) {
                        throw new GoalFileError("directory_cursor_stale", 409);
                    }
                    offset = value[1];
                }
                result = { path, entries: entries.slice(offset, offset + limit),
                    ...(offset + limit < entries.length ? { nextCursor: pack(scope, kind, path, [version, offset + limit]) } : {}) };
            } else if (kind === "function") {
                const claimed = unpack(scope, kind, path, query.get("anchor") ?? "");
                if (!Array.isArray(claimed) || typeof claimed[0] !== "string" || !Number.isSafeInteger(claimed[1]) || claimed[1] < 1) {
                    throw new GoalFileError("function_unavailable", 404);
                }
                const text = await readGoalText(root, path);
                if (hashSource(text) !== claimed[0]) throw new GoalFileError("function_source_changed", 409);
                result = { path, text, line: claimed[1] };
            } else {
                result = { path, text: await readGoalText(root, path) };
            }
            if ((await scopeFor(goalId)).scope !== scope) throw new GoalFileError("goal_root_unmounted", 403);
            return context.json(result);
        } catch (error) {
            return error instanceof GoalFileError
                ? context.json({ error: error.code }, error.status)
                : context.json({ error: "file_read_unavailable" }, 503);
        }
    };
    for (const kind of ["directory", "text", "function"] as const) routes.get(base + kind, context => read(context, kind));
    return { routes, functionAnchors };
}
