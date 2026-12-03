import {
    openProjectInstance,
    resolveLocalProjectIdentity,
    type LocalProjectOpenRequest,
    type ProjectInstance,
} from "./project-instance";
import type { BrowserUnreadableGoal } from "../../../packages/browser/src/index";
import { HostSettings, type HostSettingsWriteRequest, type HostSettingsWriteResult } from "./host-settings";
import type { ProjectRegistry } from "./project-registry";

/**
 * 本地宿主共享的环境、外部身份与项目登记表。
 *
 * @remarks
 * 提供 `registry` 时，实例在每次创建 Goal 前按 `projectId` 读取登记表当前主目录，并按登记表
 * 判定旧 Goal 的项目目录是否仍挂载；省略时宿主没有目录登记表，实例只覆盖自己的执行根。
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
    /** 提供项目主目录与已挂载目录的登记表；省略时宿主没有登记表。 */
    readonly registry?: ProjectRegistry;
}

type ProjectEntry =
    | { readonly kind: "opening"; readonly promise: Promise<ProjectInstance> }
    | { readonly kind: "open"; readonly instance: ProjectInstance }
    | {
        readonly kind: "closing";
        readonly request: Promise<void>;
        /** 资源结算的最终结果；成功时解析为 `undefined`，失败时解析为错误。 */
        readonly settlement: Promise<unknown | undefined>;
    }
    | { readonly kind: "failed"; readonly error: unknown };

/**
 * 同一项目的上一实例仍在结算、当前不能重新打开时抛出的稳定错误。
 *
 * @remarks
 * 只表示打开动作被拒绝，不撤销原实例的结算。原实例释放项目锁后，同一宿主可以重新
 * 打开该项目；宿主据此映射 `project_closing`。
 *
 * @example
 * ```ts
 * try {
 *     await host.openProject({ projectId, mainFolderRoot: "/workspace/project" });
 * } catch (error) {
 *     if (error instanceof ProjectClosingError) console.warn(error.code);
 * }
 * ```
 */
export class ProjectClosingError extends Error {
    /** 稳定错误码，供宿主映射 HTTP 状态。 */
    readonly code = "project_closing";

    /**
     * @param projectId - 仍在结算的项目标识，用于诊断。
     * @param cause - 关闭请求未在等待期限内完成的原始错误；省略时使用通用说明。
     */
    constructor(projectId: string, cause?: unknown) {
        super(cause instanceof Error ? cause.message : `Project ${projectId} is still closing`,
            cause === undefined ? undefined : { cause });
        this.name = "ProjectClosingError";
    }
}

/**
 * 一个已打开项目的稳定身份与执行根。
 *
 * @remarks
 * 只包含可展示的路由身份，不暴露 Store、Scheduler 或 Worker 句柄。`unreadableGoals`
 * 只列出本次启动被隔离的不可读 Goal 诊断，不携带快照正文。
 *
 * @example
 * ```ts
 * const summary: LocalProjectSummary = { projectId: "a1b2", workspaceRoot: "/workspace/project" };
 * ```
 */
export interface LocalProjectSummary {
    /** 项目登记表中的稳定标识；项目作用域 HTTP 路由使用它定位实例。 */
    readonly projectId: string;
    /** 主目录规范化后的项目执行根。 */
    readonly workspaceRoot: string;
    /** 本次启动被隔离的不可读 Goal 诊断。 */
    readonly unreadableGoals?: readonly BrowserUnreadableGoal[];
}

/**
 * 同一 Node 进程内的本地项目宿主。
 *
 * @remarks
 * 实例按项目标识索引：每个项目独立装配 Runtime、Trigger Store、Supervisor 锁与 Worker
 * 调度器，数据目录是 `<LAZYGOAL_HOME>/projects/<projectId>`。同一项目的并发打开共享一次
 * 启动；不同项目可以并行打开。宿主提供项目登记表时，各实例每次创建 Goal 前按登记表解析
 * 主目录，并把该项目其他已挂载目录交给工具与沙箱。关闭先停止该项目的新调用，再结算资源
 * 并释放锁，成功后允许重新打开。关闭请求的等待期限与资源结算分开：请求超时后原实例继续结算，期间打开
 * 同一项目立即报告仍在关闭，结算完成后才允许重开。结算失败时保留关闭状态，避免在同一
 * 项目上提前装配第二个实例。
 *
 * @example
 * ```ts
 * const host = new LocalHost({ env: process.env });
 * const project = await host.openProject({ projectId, mainFolderRoot: "/workspace/project" });
 * await host.closeProject(project.projectId);
 * await host.close();
 * ```
 */
export class LocalHost {
    private readonly env: NodeJS.ProcessEnv;
    private readonly externalId: string;
    private readonly settings: HostSettings;
    private readonly registry: ProjectRegistry | undefined;
    private readonly projects = new Map<string, ProjectEntry>();
    private readonly pendingOpens = new Set<Promise<unknown>>();
    /** 已开始但尚未完成的资源结算；宿主退出时需要一并等待。 */
    private readonly pendingSettlements = new Set<Promise<unknown>>();
    private closed = false;
    private closePromise: Promise<void> | undefined;

    /** @param options - 项目共享的环境与外部身份。 */
    constructor(options: LocalHostOptions = {}) {
        this.env = options.env ?? process.env;
        this.externalId = options.externalId ?? "local-host";
        this.registry = options.registry;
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
     * @param request - 登记项中的项目标识与当前主目录。
     * @returns 已完成锁、Runtime、Trigger、Scheduler 装配并接管 Worker 的实例。
     * @throws `ProjectMainFolderRequiredError` 项目还没有主目录时抛出。
     * @throws 主目录或 Home 配置无效、启动失败、上一实例仍在结算或宿主已关闭时抛出。
     * @remarks
     * 启动失败会结算已取得的资源并移除本次打开记录，调用方修复目录后可以重试。
     * 上一实例仍在结算时立即抛出 {@link ProjectClosingError}，不等待结算完成。
     * 同一个 `projectId` 即使换了主目录也复用同一实例，因此不会读写第二个数据目录。
     * @example
     * ```ts
     * const project = await host.openProject({ projectId, mainFolderRoot: "/workspace/project" });
     * ```
     */
    async openProject(request: LocalProjectOpenRequest): Promise<ProjectInstance> {
        if (this.closed) throw new Error("Local host is closed");
        const identity = await resolveLocalProjectIdentity(request, this.env);
        const projectId = identity.projectId;
        for (;;) {
            if (this.closed) throw new Error("Local host is closed");
            const entry = this.projects.get(projectId);
            if (entry === undefined) break;
            if (entry.kind === "open") {
                if (!entry.instance.isClosing) return entry.instance;
                await this.closeProject(projectId);
                continue;
            }
            if (entry.kind === "opening") return entry.promise;
            if (entry.kind === "failed") throw entry.error;
            throw new ProjectClosingError(projectId);
        }

        const promise = openProjectInstance({
            identity,
            env: this.env,
            externalId: this.externalId,
            registry: this.registry,
        }).then((instance) => {
            this.projects.set(projectId, { kind: "open", instance });
            if (this.closed) throw new Error("Local host is closed");
            return instance;
        }, (error: unknown) => {
            if (isCleanupIncomplete(error)) {
                this.projects.set(projectId, { kind: "failed", error });
            } else {
                this.projects.delete(projectId);
            }
            throw error;
        });
        this.projects.set(projectId, { kind: "opening", promise });
        this.pendingOpens.add(promise);
        void promise.finally(() => this.pendingOpens.delete(promise)).catch(() => undefined);
        return promise;
    }

    /**
     * 按项目标识返回已打开且未进入关闭的项目实例。
     *
     * @param projectId - 打开时使用的登记项目标识。
     * @returns 可受理请求的实例；正在打开、正在关闭或未知标识时返回 `undefined`。
     * @remarks 调用方不得用返回值绕过实例关闭；释放项目仍应使用 {@link closeProject}。
     * @example
     * ```ts
     * const project = host.findProject(projectId);
     * ```
     */
    findProject(projectId: string): ProjectInstance | undefined {
        const entry = this.projects.get(projectId);
        if (entry?.kind !== "open" || entry.instance.isClosing) return undefined;
        return entry.instance;
    }

    /**
     * 列出已打开且未进入关闭的项目。
     *
     * @returns 按打开顺序排列的项目标识与执行根。
     * @example
     * ```ts
     * for (const project of host.listProjects()) console.log(project.projectId);
     * ```
     */
    listProjects(): readonly LocalProjectSummary[] {
        const projects: LocalProjectSummary[] = [];
        for (const [projectId, entry] of this.projects) {
            if (entry.kind !== "open" || entry.instance.isClosing) continue;
            projects.push({
                projectId,
                workspaceRoot: entry.instance.workspaceRoot,
                ...(entry.instance.unreadableGoals().length === 0
                    ? {}
                    : { unreadableGoals: entry.instance.unreadableGoals() }),
            });
        }
        return projects;
    }

    /**
     * 关闭一个已打开项目。
     *
     * @param projectId - 打开时使用的登记项目标识。
     * @returns 项目资源结算并释放锁后完成；未知标识视为已关闭。
     * @throws 关闭请求未在等待期限内完成时抛出 {@link ProjectClosingError}；资源结算失败时抛出原错误。
     * 关闭状态保留到结算完成，成功后同一宿主可以重新打开。
     * @remarks 保留仍持有 Goal 的 Worker 进程与持久绑定，供下一次打开该项目时接管；
     * 宿主退出应使用 {@link close}。请求拒绝不停止结算：原实例释放项目锁后才允许重开。
     * @example
     * ```ts
     * await host.closeProject(projectId);
     * ```
     */
    async closeProject(projectId: string): Promise<void> {
        return this.closeProjectWith(projectId, "detach");
    }

    private async closeProjectWith(projectId: string, mode: "detach" | "terminate"): Promise<void> {
        for (;;) {
            const entry = this.projects.get(projectId);
            if (entry === undefined) return;
            if (entry.kind === "opening") {
                await entry.promise.catch(() => undefined);
                continue;
            }
            if (entry.kind === "closing") {
                await entry.request;
                return;
            }
            if (entry.kind === "failed") throw entry.error;
            const instance = entry.instance;
            const request = mode === "terminate" ? instance.closeForHostExit() : instance.close();
            const settlement = instance.settlement ?? request;
            let closing!: Extract<ProjectEntry, { readonly kind: "closing" }>;
            const outcome = settlement.then((error: unknown | undefined) => {
                if (this.projects.get(projectId) !== closing) return error;
                if (error === undefined) this.projects.delete(projectId);
                else this.projects.set(projectId, { kind: "failed", error });
                return error;
            });
            closing = { kind: "closing", request, settlement: outcome };
            this.projects.set(projectId, closing);
            this.pendingSettlements.add(outcome);
            void outcome.finally(() => this.pendingSettlements.delete(outcome)).catch(() => undefined);
            try {
                await request;
            } catch (error) {
                if (!instance.settlementDone) throw new ProjectClosingError(projectId, error);
                throw error;
            }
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
     * 方式关闭时，先开始的关闭生效。请求已超时但仍在结算的项目会等到结算完成再汇总结果。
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
            const projectCloses = [...this.projects.keys()].map((projectId) => this.closeProjectWith(projectId, "terminate"));
            const outcomes = await Promise.allSettled([settingsClose, ...projectCloses]);
            const settlements = await Promise.allSettled([...this.pendingSettlements]);
            const failures = [...outcomes, ...settlements].flatMap((outcome) =>
                outcome.status === "rejected" ? [outcome.reason as unknown]
                    : outcome.value === undefined ? [] : [outcome.value]);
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
