import type { Goal, RunStatus } from "./domain";

/**
 * Goal 聚合的持久化边界。
 *
 * @remarks
 * GoalStore 以 goalId 定位一个 Goal 的最新完整快照，不提供历史或事件查询。
 * 对同一 ID 再次保存会覆盖先前版本，实现必须在 resolve 前完成本次保存。
 * 具体内存与 JSON 文件实现由 `@lazygoal/storage` 提供。
 */
export interface GoalStore {
    /**
     * 校验并保存一个完整 Goal 快照。
     *
     * @param goal - 需要成为最新版本的完整 Session 聚合。
     * @throws 快照不符合协议或底层存储写入失败时抛出异常。
     *
     * @example
     * ```ts
     * await store.save(goal);
     * ```
     */
    save(goal: Goal): Promise<void>;

    /**
     * 恢复指定 Goal 的最新完整快照。
     *
     * @param goalId - Session 的稳定标识。
     * @returns 最新快照；不存在时返回 `undefined`。
     * @throws 已存在快照损坏或底层存储读取失败时抛出异常。
     */
    restore(goalId: string): Promise<Goal | undefined>;

    /**
     * 读取只用于变更检测的提交修订提示。
     *
     * @remarks
     * 该值必须与 `restore` 返回的 `state.commitRevision` 一致，但不保证跨进程实时；
     * 调用方只能用它判断 Goal 是否发生变化，不能用它恢复状态。省略时调用方回退
     * 完整 `restore`。
     *
     * @param goalId - Session 的稳定标识。
     * @returns 当前提交修订；Goal 不存在时返回 `undefined`。
     * @throws 底层读取失败时传播异常。
     * @example
     * ```ts
     * const revision = await store.readRevision?.("goal-1");
     * ```
     */
    readRevision?(goalId: string): Promise<number | undefined>;
}

/**
 * 可恢复 Goal 列表中的轻量摘要。
 *
 * @remarks
 * `updatedAt` 是正式 JSON 快照最近一次成功原子替换后的文件修改时间，使用
 * ISO 8601 UTC 字符串表示。条目不包含完整 Goal，调用方需要通过 `goalId`
 * 再次恢复快照；终态 Run 不会出现在列表中。
 *
 * @example
 * ```ts
 * const entry: GoalCatalogEntry = {
 *     goalId: "goal-1",
 *     runId: "run-1",
 *     intent: "实现恢复能力",
 *     workflowPhase: "executing",
 *     runStatus: "waiting",
 *     updatedAt: "2026-08-17T00:00:00.000Z",
 * };
 * ```
 */
export interface GoalCatalogEntry {
    /** Goal 的稳定标识，用于后续 restore。 */
    readonly goalId: string;
    /** 当前快照中 Run 的稳定标识。 */
    readonly runId: string;
    /** Goal 的简短摘要标题；未记录时由展示层回退到 `intent`。 */
    readonly title?: string;
    /** Goal 创建时冻结的原始意图。 */
    readonly intent: string;
    /** 当前统一执行工作流阶段。 */
    readonly workflowPhase: Goal["state"]["workflow"]["phase"];
    /** 当前 Run 状态；该列表不会返回三个终态。 */
    readonly runStatus: RunStatus;
    /** 最近成功快照的 ISO 8601 UTC 修改时间。 */
    readonly updatedAt: string;
    /** 当前快照 Run 的已提交序列号边界。 */
    readonly committedThroughSequence?: number;
    /** Goal 是否从默认看板归档；只影响浏览器展示。 */
    readonly archived?: boolean;
}

/**
 * Goal 目录扫描结果。
 *
 * @remarks
 * `entries` 只包含通过当前快照协议校验的摘要；`unreadableCount` 是被跳过
 * 的历史快照数量。跳过的快照不进入列表，但仍计数上报，使调用方能够说明
 * 列表不完整，而不是把不可读数据当作不存在。
 *
 * @example
 * ```ts
 * const scan: GoalCatalogScan = { entries: [], unreadableCount: 3 };
 * ```
 */
export interface GoalCatalogScan {
    /** 通过当前快照协议校验的 Goal 摘要，按最近更新时间倒序。 */
    readonly entries: readonly GoalCatalogEntry[];
    /** 无法解码、已从 `entries` 中跳过的历史快照数量。 */
    readonly unreadableCount: number;
}

/**
 * 查询可恢复 Goal 摘要的目录边界。
 *
 * @remarks
 * 目录只反映最近成功持久化的完整快照，不提供历史版本或事件查询；实现
 * 必须对正式快照执行完整协议校验，损坏快照应阻止本次查询并暴露协议错误。
 *
 * @example
 * ```ts
 * const catalog: GoalCatalog = store;
 * const resumable = await catalog.listResumable();
 * ```
 */
export interface GoalCatalog {
    /**
     * 扫描并按最近更新时间倒序返回非终态 Goal。
     *
     * @returns 按 `mtime` 降序排列的摘要；相同时间使用 `goalId` 升序。
     * @throws 正式 JSON 快照损坏或目录读取失败时抛出异常；目录不存在时返回空列表。
     */
    listResumable(): Promise<readonly GoalCatalogEntry[]>;

    /**
     * 扫描并按最近更新时间倒序返回所有已持久化的 Goal 摘要（包含终态）。
     *
     * @remarks
     * 供历史复盘与轨迹检查器查看完整历史，不以是否可恢复作为过滤条件。
     * 单条快照无法解码时跳过该条并计入 {@link GoalCatalogScan.unreadableCount}，
     * 不让一条历史快照使整份列表不可用；目录级读取失败仍拒绝。
     * 未实现该方法的实现方，调用方可回退至 {@link listResumable}。
     *
     * @returns 可解码快照的摘要与被跳过的不可解码快照数量；摘要按 `mtime` 降序排列，相同时间使用 `goalId` 升序。
     * @throws 目录读取失败时抛出异常；目录不存在时返回空列表。
     * @example
     * ```ts
     * const catalog: GoalCatalog = store;
     * const scan = await catalog.listHistory?.();
     * console.log(scan?.entries.length, scan?.unreadableCount);
     * ```
     */
    listHistory?(): Promise<GoalCatalogScan>;
}
