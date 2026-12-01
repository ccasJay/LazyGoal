import {
    openProjectInstance,
    resolveLocalProjectIdentity,
    type ProjectInstance,
} from "./project-instance";
import { HostSettings, type HostSettingsWriteRequest, type HostSettingsWriteResult } from "./host-settings";

/** 本地宿主共享的环境与外部身份。
 *
 * @example
 * ```ts
 * const options: LocalHostOptions = { env: process.env, externalId: "local" };
 * ```
 */
export interface LocalHostOptions {
    /** 解析 `LAZYGOAL_HOME`、模型配置和 Worker 的环境；省略时使用当前进程环境。 */
    readonly env?: NodeJS.ProcessEnv;
    /** 写入 Trigger 来源与授权账本的外部身份；省略时使用 `local-host`。 */
    readonly externalId?: string;
}

type ProjectEntry =
    | { readonly kind: "opening"; readonly promise: Promise<ProjectInstance> }
    | { readonly kind: "open"; readonly instance: ProjectInstance }
    | { readonly kind: "closing"; readonly promise: Promise<void> }
    | { readonly kind: "failed"; readonly error: unknown };

/**
 * 一个已打开项目的稳定身份与执行根。
 *
 * @remarks
 * 只包含可展示的路由身份，不暴露 Store、Scheduler 或 Worker 句柄。
 *
 * @example
 * ```ts
 * const summary: LocalProjectSummary = { workspaceId: "a1b2", workspaceRoot: "/workspace/project" };
 * ```
 */
export interface LocalProjectSummary {
    /** 按工作区身份计算的稳定标识；项目作用域 HTTP 路由使用它定位实例。 */
    readonly workspaceId: string;
    /** 规范化后的项目执行根目录。 */
    readonly workspaceRoot: string;
}

/**
 * 同一 Node 进程内的本地项目宿主。
 *
 * @remarks
 * 每个项目按现有工作区身份独立装配 Runtime、Trigger Store、Supervisor 锁与 Worker
 * 调度器。相同身份的并发打开共享一次启动；不同项目可以并行打开。关闭先停止该项目的
 * 新调用，再结算资源并释放锁，成功后允许重新打开。关闭失败时保留关闭状态，避免在
 * 同一目录提前装配第二个实例。
 *
 * @example
 * ```ts
 * const host = new LocalHost({ env: process.env });
 * const project = await host.openProject("/workspace/project");
 * await host.closeProject(project.workspaceId);
 * await host.close();
 * ```
 */
export class LocalHost {
    private readonly env: NodeJS.ProcessEnv;
    private readonly externalId: string;
    private readonly settings: HostSettings;
    private readonly projects = new Map<string, ProjectEntry>();
    private readonly pendingOpens = new Set<Promise<unknown>>();
    private closed = false;
    private closePromise: Promise<void> | undefined;

    /** @param options - 项目共享的环境与外部身份。 */
    constructor(options: LocalHostOptions = {}) {
        this.env = options.env ?? process.env;
        this.externalId = options.externalId ?? "local-host";
        this.settings = new HostSettings(this.env, true);
    }

    /**
     * 按版本原子更新宿主 `LAZYGOAL_HOME` 的设置，与打开的项目无关。
     *
     * @param request - 基于读取版本的路径编辑。
     * @returns 新版本，或保持原文件的冲突或校验失败。
     * @throws 宿主开始关闭或底层文件写入失败时抛出。
     * @example
     * ```ts
     * const saved = await host.writeSettings({ expected: snapshot.version, edits });
     * ```
     */
    writeSettings(request: HostSettingsWriteRequest): Promise<HostSettingsWriteResult> {
        return this.settings.write(request);
    }

    /**
     * 按项目身份打开实例；已打开时复用，正在打开时共享同一启动。
     *
     * @param directory - 项目执行目录。
     * @returns 已完成锁、Runtime、Trigger、Scheduler 装配并接管 Worker 的实例。
     * @throws 目录或工作区配置无效、启动失败、或宿主已关闭时抛出。
     * @remarks 启动失败会结算已取得的资源并移除本次打开记录，调用方修复目录后可以重试。
     * @example
     * ```ts
     * const project = await host.openProject("/workspace/project");
     * ```
     */
    async openProject(directory: string): Promise<ProjectInstance> {
        if (this.closed) throw new Error("Local host is closed");
        const identity = await resolveLocalProjectIdentity(directory, this.env);
        for (;;) {
            if (this.closed) throw new Error("Local host is closed");
            const entry = this.projects.get(identity.workspaceId);
            if (entry === undefined) break;
            if (entry.kind === "open") {
                if (!entry.instance.isClosing) return entry.instance;
                await this.closeProject(identity.workspaceId);
                continue;
            }
            if (entry.kind === "opening") return entry.promise;
            if (entry.kind === "failed") throw entry.error;
            await entry.promise;
        }

        const promise = openProjectInstance({
            identity,
            env: this.env,
            externalId: this.externalId,
        }).then((instance) => {
            this.projects.set(identity.workspaceId, { kind: "open", instance });
            if (this.closed) throw new Error("Local host is closed");
            return instance;
        }, (error: unknown) => {
            if (isCleanupIncomplete(error)) {
                this.projects.set(identity.workspaceId, { kind: "failed", error });
            } else {
                this.projects.delete(identity.workspaceId);
            }
            throw error;
        });
        this.projects.set(identity.workspaceId, { kind: "opening", promise });
        this.pendingOpens.add(promise);
        void promise.finally(() => this.pendingOpens.delete(promise)).catch(() => undefined);
        return promise;
    }

    /**
     * 按工作区标识返回已打开且未进入关闭的项目实例。
     *
     * @param workspaceId - 打开时得到的稳定工作区标识。
     * @returns 可受理请求的实例；正在打开、正在关闭或未知标识时返回 `undefined`。
     * @remarks 调用方不得用返回值绕过实例关闭；释放项目仍应使用 {@link closeProject}。
     * @example
     * ```ts
     * const project = host.findProject(workspaceId);
     * ```
     */
    findProject(workspaceId: string): ProjectInstance | undefined {
        const entry = this.projects.get(workspaceId);
        if (entry?.kind !== "open" || entry.instance.isClosing) return undefined;
        return entry.instance;
    }

    /**
     * 列出已打开且未进入关闭的项目。
     *
     * @returns 按打开顺序排列的工作区标识与执行根。
     * @example
     * ```ts
     * for (const project of host.listProjects()) console.log(project.workspaceId);
     * ```
     */
    listProjects(): readonly LocalProjectSummary[] {
        const projects: LocalProjectSummary[] = [];
        for (const [workspaceId, entry] of this.projects) {
            if (entry.kind !== "open" || entry.instance.isClosing) continue;
            projects.push({ workspaceId, workspaceRoot: entry.instance.workspaceRoot });
        }
        return projects;
    }

    /**
     * 关闭一个已打开项目。
     *
     * @param workspaceId - 打开时得到的稳定工作区标识。
     * @returns 项目资源结算并释放锁后完成；未知标识视为已关闭。
     * @throws 项目关闭未完整完成时抛出；关闭状态会保留，后续打开不会抢先装配新实例。
     * @remarks 保留仍持有 Goal 的 Worker 进程与持久绑定，供下一次打开该项目时接管；
     * 宿主退出应使用 {@link close}。
     * @example
     * ```ts
     * await host.closeProject(project.workspaceId);
     * ```
     */
    async closeProject(workspaceId: string): Promise<void> {
        return this.closeProjectWith(workspaceId, "detach");
    }

    private async closeProjectWith(workspaceId: string, mode: "detach" | "terminate"): Promise<void> {
        for (;;) {
            const entry = this.projects.get(workspaceId);
            if (entry === undefined) return;
            if (entry.kind === "opening") {
                await entry.promise.catch(() => undefined);
                continue;
            }
            if (entry.kind === "closing") {
                await entry.promise;
                return;
            }
            if (entry.kind === "failed") throw entry.error;
            const closing = mode === "terminate" ? entry.instance.closeForHostExit() : entry.instance.close();
            const promise = closing.then(() => {
                this.projects.delete(workspaceId);
            });
            this.projects.set(workspaceId, { kind: "closing", promise });
            await promise;
            return;
        }
    }

    /**
     * 停止受理新项目和设置写入，结算在途写入并关闭所有项目。
     *
     * @returns 所有项目关闭后完成；任一项目失败时等待其余项目结算后聚合抛出。
     * @throws 项目关闭失败时抛出；失败项目的关闭状态仍保留。
     * @remarks
     * 宿主退出时终止仍持有 Goal 的 Worker，并等待恢复证据落盘；项目关闭入口使用
     * {@link closeProject}，保持 Worker 供下一位 Supervisor 接管。同一项目正在以另一种
     * 方式关闭时，先开始的关闭生效。
     * @example
     * ```ts
     * await host.close();
     * ```
     */
    close(): Promise<void> {
        if (this.closePromise !== undefined) return this.closePromise;
        this.closed = true;
        const settingsClose = this.settings.close();
        this.closePromise = (async () => {
            await Promise.allSettled([...this.pendingOpens]);
            const projectCloses = [...this.projects.keys()].map((workspaceId) => this.closeProjectWith(workspaceId, "terminate"));
            const outcomes = await Promise.allSettled([settingsClose, ...projectCloses]);
            const failures = outcomes.flatMap((outcome) =>
                outcome.status === "rejected" ? [outcome.reason as unknown] : []);
            if (failures.length > 0) {
                throw new AggregateError(failures, "Local host did not close every project cleanly");
            }
        })();
        return this.closePromise;
    }
}

function isCleanupIncomplete(error: unknown): boolean {
    return error instanceof AggregateError
        && (error as AggregateError & { readonly cleanupIncomplete?: unknown }).cleanupIncomplete === true;
}
