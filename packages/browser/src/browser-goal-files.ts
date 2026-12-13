import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { posix } from "node:path";
import { bodyLimit } from "hono/body-limit";
import { browserGoalFileSaveInputBinding, type BrowserGoalDirectoryPage, type BrowserGoalFileEditor,
    type BrowserGoalFileText, type BrowserGoalFunctionSource, type BrowserGoalFileInvalidation } from "../../web-contracts/src/index";
import { hashSource } from "./archviewer/source-fingerprint";
import { checkRelativePath, GoalFileError, GOAL_FILE_RECOVERY_DIRECTORY, GOAL_TEXT_MAX_BYTES,
    listGoalDirectory, readGoalText, readWritableGoalText, watchGoalDirectory } from "./goal-file-reader";
import { createGoalFileRecovery, serializeGoalFileEdit, type GoalFileEditorStorage } from "./goal-file-editor";

/** 由宿主重新核对项目登记与 Goal 冻结执行根；绝对根仅留在服务端。 */
export type GoalFileRoot = { readonly ok: true; readonly root: string }
    | { readonly ok: false; readonly error: "goal_not_found" | "goal_root_unmounted" | "goal_root_unassigned" | "goal_root_missing" | "file_access_denied" };

const statusByRootError = { goal_not_found: 404, goal_root_unmounted: 403, goal_root_unassigned: 503, goal_root_missing: 503, file_access_denied: 403 } as const;

/** 重验已授权执行根，文件浏览与 Run 审阅使用相同的节点身份。 */
export async function resolveGoalFileScope(resolveRoot: (goalId: string) => Promise<GoalFileRoot>, goalId: string) {
    const source = await resolveRoot(goalId);
    if (!source.ok) throw new GoalFileError(source.error, statusByRootError[source.error]);
    const root = source.root;
    if (root.split("/").some(part => part.normalize("NFKC").toLowerCase() === GOAL_FILE_RECOVERY_DIRECTORY)) {
        throw new GoalFileError("file_access_denied", 403);
    }
    const info = await lstat(root, { bigint: true }).catch(() => undefined);
    if (info === undefined || !info.isDirectory()) throw new GoalFileError("goal_root_missing", 503);
    if (await realpath(root) !== root) throw new GoalFileError("file_access_denied", 403);
    return { root: { path: root, dev: info.dev, ino: info.ino }, scope: JSON.stringify([goalId, root, String(info.dev), String(info.ino)]) };
}

/**
 * 为一个已打开 Desktop 项目构建 Goal 文件查询和可选的显式编辑入口，并向同一实例的架构扫描提供签发器。
 * @remarks 不挂载到通用 Web；宿主的 bearer 校验与项目所有权检查先于此入口。凭据不保存正文或宿主绝对路径，
 * 不跨 Goal、目录、根节点或实例复用。响应不缓存，返回前再次检查当前权限。
 * 仅 Desktop 提供私有项目数据目录时启用编辑。打开前预检普通权限及元数据，保存时仍须独立复核匹配版本。
 * @example
 * ```ts
 * const files = createBrowserGoalFiles(readCurrentGoalRoot);
 * projectApp.route("/api", files.routes);
 * ```
 */
export function createBrowserGoalFiles(resolveRoot: (goalId: string) => Promise<GoalFileRoot>, editorStorage?: GoalFileEditorStorage) {
    const key = randomBytes(32);
    const editor = editorStorage === undefined ? undefined : createGoalFileRecovery(editorStorage);
    const scopeFor = (goalId: string) => resolveGoalFileScope(resolveRoot, goalId);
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
    if (editor !== undefined) {
        // 文件系统事件是短暂的重读提示，不进入 Goal 的持久事件流。
        let fileSubscriptions = 0;
        routes.get(base + "changes", async (context) => {
            const goalId = context.req.param("goalId");
            const query = new URL(context.req.url).searchParams;
            const directories = query.getAll("directory");
            const file = query.get("file") ?? undefined;
            if (!goalId || !/^[A-Za-z0-9_-]{1,128}$/.test(goalId) || query.getAll("file").length > 1
                || [...query.keys()].some(name => name !== "directory" && name !== "file")
                || directories.length > 32 || new Set(directories).size !== directories.length
                || (file === undefined && directories.length === 0)) {
                return context.json({ error: "invalid_file_request" }, 400);
            }
            try {
                for (const directory of directories) checkRelativePath(directory, true);
                if (file !== undefined) checkRelativePath(file, false);
                const source = await scopeFor(goalId);
                if (fileSubscriptions >= 8) return context.json({ error: "file_read_unavailable" }, 503);
                fileSubscriptions++;
                const response = streamSSE(context, async (stream) => {
                    const added = new Set<string>(directories);
                    let refreshFile = file !== undefined;
                    const parent = file === undefined ? undefined : posix.dirname(file) === "." ? "" : posix.dirname(file);
                    const name = file === undefined ? undefined : posix.basename(file);
                    const watches: Awaited<ReturnType<typeof watchGoalDirectory>>[] = [];
                    let done = false;
                    let wake: () => void = () => {};
                    let debounce: ReturnType<typeof setTimeout> | undefined;
                    let heartbeat: ReturnType<typeof setTimeout> | undefined;
                    const release = () => {
                        if (done) return;
                        done = true;
                        clearTimeout(debounce);
                        clearTimeout(heartbeat);
                        for (const watch of watches.splice(0)) watch.close();
                        fileSubscriptions--;
                        wake();
                    };
                    stream.onAbort(release);
                    if (stream.aborted || context.req.raw.signal.aborted) { release(); return; }
                    try {
                        for (const directory of new Set([...directories, ...(parent === undefined ? [] : [parent])])) {
                            if (done) return;
                            const stop = await watchGoalDirectory(source.root, directory, (event, changed) => {
                                if (done) return;
                                if (changed !== null) {
                                    if (changed.includes("/")) return;
                                    try { checkRelativePath(changed, false); } catch { return; }
                                }
                                if (directories.includes(directory)) added.add(directory);
                                // 有的平台用被移动目录的名称报告自身的变化。
                                const directoryMoved = event === "rename" && changed === posix.basename(directory || source.root.path);
                                if (directory === parent && (changed === name || changed === null || directoryMoved)) refreshFile = true;
                                if (debounce === undefined && (added.size > 0 || refreshFile)) {
                                    debounce = setTimeout(() => wake(), 150);
                                }
                            }, release);
                            if (done) { stop.close(); return; }
                            watches.push(stop);
                        }
                        while (!done) {
                            clearTimeout(debounce);
                            clearTimeout(heartbeat);
                            debounce = undefined;
                            const pending = new Promise<void>(resolve => { wake = resolve; });
                            // 发布前重新确认仍是原 Goal 的执行目录。
                            if ((await scopeFor(goalId)).scope !== source.scope
                                || (await Promise.all(watches.map(watch => watch.valid()))).some(valid => !valid)
                                || done) break;
                            const change: BrowserGoalFileInvalidation = { directories: [...added], file: refreshFile };
                            added.clear();
                            refreshFile = false;
                            if (change.directories.length > 0 || change.file) {
                                await stream.writeSSE({ event: "invalidate", data: JSON.stringify(change) });
                            } else {
                                await stream.writeSSE({ event: "heartbeat", data: "" });
                            }
                            heartbeat = setTimeout(() => wake(), 15_000);
                            await pending;
                        }
                    } catch {
                        // 监听关闭或不可用时，客户端限频重查可见范围。
                    } finally {
                        release();
                    }
                });
                response.headers.set("Cache-Control", "no-cache, no-transform");
                response.headers.set("X-Accel-Buffering", "no");
                return response;
            } catch (error) {
                return error instanceof GoalFileError ? context.json({ error: error.code }, error.status)
                    : context.json({ error: "file_read_unavailable" }, 503);
            }
        });
        const edit = async (context: Context, operation: "read" | "save" | "previous") => {
            context.header("Cache-Control", "no-store");
            try {
                const { goalId } = context.req.param();
                const query = new URL(context.req.url).searchParams;
                if (!goalId || !/^[A-Za-z0-9_-]{1,128}$/.test(goalId) || [...query.keys()].some(name => name !== "path")
                    || query.getAll("path").length !== 1) throw new GoalFileError("invalid_file_request", 400);
                const path = query.get("path")!;
                checkRelativePath(path, false);
                const source = await scopeFor(goalId);
                const version = (file: Awaited<ReturnType<typeof readWritableGoalText>>) => pack(source.scope, "editor", path, [file.stamp, file.digest, String(file.parent.dev), String(file.parent.ino)]);
                const requireScope = async () => {
                    if ((await scopeFor(goalId)).scope !== source.scope) throw new GoalFileError("goal_root_unmounted", 403);
                };
                const response = async (file: Awaited<ReturnType<typeof readWritableGoalText>>): Promise<BrowserGoalFileEditor> => {
                    const hasPrevious = await editor.previous(source.scope, path, file.digest) !== undefined;
                    await requireScope();
                    return { path, text: file.text, version: version(file), hasPrevious };
                };
                if (operation !== "save") {
                    const file = await readWritableGoalText(source.root, path);
                    if (operation === "read") {
                        await editor.preflight(source.root, file);
                        return context.json(await response(file));
                    }
                    const text = await editor.previous(source.scope, path, file.digest);
                    await requireScope();
                    if (text === undefined) throw new GoalFileError("file_previous_unavailable", 404);
                    return context.json({ path, text } satisfies BrowserGoalFileText);
                }
                const json: unknown = await context.req.json().catch(() => undefined);
                const command = browserGoalFileSaveInputBinding.read(json, "reject");
                if (!command.ok || !command.data.version) throw new GoalFileError("invalid_file_request", 400);
                const first = await readWritableGoalText(source.root, path);
                if (version(first) !== command.data.version) throw new GoalFileError("file_version_changed", 409);
                return await serializeGoalFileEdit(first.parent, async () => {
                    await requireScope();
                    const current = await readWritableGoalText(source.root, path);
                    if (version(current) !== command.data.version || current.parent.dev !== first.parent.dev || current.parent.ino !== first.parent.ino) {
                        throw new GoalFileError("file_version_changed", 409);
                    }
                    await editor.write(source.root, source.scope, path, current, command.data.text, requireScope);
                    try {
                        const written = await readWritableGoalText(source.root, path);
                        if (written.text !== command.data.text) throw new Error("Text changed after save");
                        return context.json(await response(written));
                    } catch { throw new GoalFileError("file_save_unconfirmed", 409); }
                });
            } catch (error) {
                return error instanceof GoalFileError
                    ? context.json({ error: error.code }, error.status)
                    : context.json({ error: "file_save_unavailable" }, 503);
            }
        };
        routes.get(base + "editor", context => edit(context, "read"));
        routes.get(base + "previous", context => edit(context, "previous"));
        routes.put(base + "editor", bodyLimit({ maxSize: GOAL_TEXT_MAX_BYTES * 6 + 2048,
            onError: context => { context.header("Cache-Control", "no-store"); return context.json({ error: "file_too_large" }, 413); } }),
        context => edit(context, "save"));
    }
    return { routes, functionAnchors };
}
