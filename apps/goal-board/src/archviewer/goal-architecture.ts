import type {
  BrowserArchitectureDependencyKind,
  BrowserGoalFunctionSource,
  BrowserArchitectureGraph,
  BrowserArchitectureProposalReview,
  BrowserArchitectureMetricsRefreshStatus,
  BrowserArchitectureReferencePreview,
  BrowserArchitectureSourceRevision,
} from "../../../../packages/web-contracts/src/index";
import { BrowserApiError, browserApi } from "../api";

/** 会话中已提交的提案引用，复用作用域内的只读比较。 */
export type ArchitectureProposalSelection = { readonly runId: string; readonly sequence: number };

/**
 * 绑定到一个 Goal 的架构数据读取入口。
 *
 * @remarks
 * 每个方法都显式携带所属项目与 Goal，扫描根由 sidecar 按该 Goal 记录的执行位置决定。
 * 界面只持有一个 Architecture 视图，切换 Goal 时替换这套绑定，因此迟到的旧结果不会
 * 写入新视图。
 *
 * @example
 * ```ts
 * const api = goalArchitectureApi("project-1", "goal-1");
 * const graph = await api.readGraph();
 * ```
 */
export interface GoalArchitectureApi {
  /** 读取该 Goal 执行目录的架构图。 */
  readonly readGraph: (signal?: AbortSignal) => Promise<BrowserArchitectureGraph>;
  readonly readProposal: (proposal: ArchitectureProposalSelection, signal?: AbortSignal) => Promise<BrowserArchitectureProposalReview>;
  /** 读取该 Goal 执行目录当前的源码版本。 */
  readonly readSourceRevision: (signal?: AbortSignal) => Promise<BrowserArchitectureSourceRevision>;
  /** 复核图中函数的作用域、唯一身份和源码版本；无法验证时不退回整文件。 */
  readonly readFunction: (path: string, anchor: string, signal?: AbortSignal) => Promise<BrowserGoalFunctionSource>;
  /** 读取该 Goal 执行目录中一条文件依赖的源码预览。 */
  readonly readReference: (
    from: string,
    to: string,
    signal?: AbortSignal,
    kind?: BrowserArchitectureDependencyKind,
  ) => Promise<BrowserArchitectureReferencePreview>;
  /** 读取该 Goal 执行目录中一个范围的指标采集状态。 */
  readonly readMetricsRefresh: (
    scope: string,
    signal?: AbortSignal,
  ) => Promise<BrowserArchitectureMetricsRefreshStatus>;
  /** 为该 Goal 执行目录中的一个范围启动指标采集。 */
  readonly startMetricsRefresh: (scope: string) => Promise<BrowserArchitectureMetricsRefreshStatus>;
}

/**
 * 构造绑定到某个 Goal 的架构数据读取入口。
 *
 * @param projectId - Goal 所属项目身份。
 * @param goalId - 目标 Goal 的稳定标识。
 * @returns 只访问该项目与 Goal 的读取入口。
 * @example
 * ```ts
 * const api = goalArchitectureApi(projectId, goalId);
 * ```
 */
export function goalArchitectureApi(projectId: string, goalId: string): GoalArchitectureApi {
  return {
    readFunction: (path, anchor, signal) => browserApi.goalFunctionSource(projectId, goalId, path, anchor, signal),
    readGraph: signal => browserApi.readGoalArchitecture(projectId, goalId, signal),
    readProposal: ({ runId, sequence }, signal) => browserApi.readGoalArchitectureProposal(projectId, goalId, runId, sequence, signal),
    readSourceRevision: signal => browserApi.readGoalArchitectureSourceRevision(projectId, goalId, signal),
    readReference: (from, to, signal, kind) =>
      browserApi.readGoalArchitectureReference(projectId, goalId, from, to, signal, kind),
    readMetricsRefresh: (scope, signal) =>
      browserApi.readGoalArchitectureMetricsRefresh(projectId, goalId, scope, signal),
    startMetricsRefresh: scope =>
      browserApi.startGoalArchitectureMetricsRefresh(projectId, goalId, scope),
  };
}

/**
 * 架构读取失败的展示分类。
 *
 * @remarks
 * `execution-directory-missing` 表示该 Goal 记录的执行目录或 worktree 已从磁盘删除：页面
 * 显示不可用状态与原始位置，不提供重试，因为重试不会恢复目录。`directory` 是 sidecar 报告
 * 的原位置；报告只带错误码时不带该字段，调用方回落到 Goal 记录的执行位置。其余失败仍可
 * 重试。
 *
 * @example
 * ```ts
 * const failure = classifyGoalArchitectureFailure(error);
 * if (failure.kind === "execution-directory-missing") showUnavailable(failure.directory);
 * ```
 */
export type GoalArchitectureFailure =
  | { readonly kind: "execution-directory-missing"; readonly directory?: string }
  | { readonly kind: "request-failed" };

/** sidecar 用于报告「记录的执行位置已不存在」的稳定错误码。 */
const missingDirectoryCodes: ReadonlySet<string> = new Set([
  "architecture_source_missing",
  "directory_missing",
  "project_not_found",
]);

/**
 * 判断架构读取失败是否应显示为执行目录不可用。
 *
 * @remarks
 * `architecture_source_missing` 是 Goal 级路由报告执行目录已删除的稳定错误码，响应体带上
 * 原位置的绝对路径。`directory_missing` 与 `project_not_found` 沿用同一结论，使项目目录
 * 问题的旧报告方式仍然显示为不可用。三者都不该被其他目录替代，也不该提示重试。
 *
 * @param error - 架构请求抛出的错误。
 * @returns 失败分类；目录缺失时带上 sidecar 报告的原位置（如果有）。
 * @example
 * ```ts
 * classifyGoalArchitectureFailure(error);
 * // { kind: "execution-directory-missing", directory: "/Users/me/code/project" }
 * ```
 */
export function classifyGoalArchitectureFailure(error: unknown): GoalArchitectureFailure {
  if (error instanceof BrowserApiError && missingDirectoryCodes.has(error.code)) {
    return {
      kind: "execution-directory-missing",
      ...(error.directory === undefined ? {} : { directory: error.directory }),
    };
  }
  return { kind: "request-failed" };
}

/**
 * 架构读取失败对应的界面展示结论。
 *
 * @remarks
 * `unavailable` 只用于执行目录已不存在：说明原因并给出原位置，界面据此显示返回会话的入口
 * 而不提供重试。`error` 表示其他读取失败，仍可重试。
 *
 * @example
 * ```ts
 * const view = selectGoalArchitectureFailureView(error, { root: "/Users/me/repo" });
 * ```
 */
export type GoalArchitectureFailureView =
  | { readonly kind: "unavailable"; readonly explanation: string; readonly path?: string }
  | { readonly kind: "error"; readonly detail?: string; readonly rescan?: true };

/**
 * 把一次架构读取失败转换成界面展示结论。
 *
 * @remarks
 * 目录缺失时优先使用 sidecar 在响应体里报告的原位置，其次回落到该 Goal 记录的执行目录
 * （`root`），最后回落到创建时授权的项目目录（`projectRoot`）；三者都没有时只显示说明。
 * 其他失败保留服务端诊断，供可重试的错误状态显示。
 *
 * @param error - 架构请求抛出的错误。
 * @param location - 该 Goal 记录的执行位置；没有记录时省略。
 * @returns 界面应显示的不可用或可重试错误。
 * @example
 * ```ts
 * const view = selectGoalArchitectureFailureView(error, { root: "/Users/me/repo" });
 * if (view.kind === "unavailable") showUnavailable(view.explanation, view.path);
 * ```
 */
export function selectGoalArchitectureFailureView(
  error: unknown,
  location: { readonly root?: string; readonly projectRoot?: string } = {},
): GoalArchitectureFailureView {
  const failure = classifyGoalArchitectureFailure(error);
  if (failure.kind === "execution-directory-missing") {
    const path = failure.directory ?? location.root ?? location.projectRoot;
    return {
      kind: "unavailable",
      explanation: "The execution directory for this Goal is missing. Restore it to read its architecture.",
      ...(path === undefined ? {} : { path }),
    };
  }
  if (error instanceof BrowserApiError && error.code === "goal_root_unmounted") {
    return { kind: "unavailable", explanation: "Reattach the execution folder to read its architecture.", path: location.root };
  }
  if (error instanceof BrowserApiError && error.code === "architecture_source_too_large") {
    const path = error.architectureSourcePath;
    return { kind: "error", rescan: true, detail: path === undefined
      ? "A source file exceeds the 1 MiB limit." : `Source file exceeds the 1 MiB limit: ${path}` };
  }
  if (error instanceof BrowserApiError && error.code === "architecture_scan_limit") {
    return { kind: "error", rescan: true, detail: "The total architecture scan budget was exceeded." };
  }
  const detail = error instanceof BrowserApiError
    ? error.code === "architecture_scan_changed" ? "Sources changed during the scan. Refresh Architecture." : error.detail
    : undefined;
  return { kind: "error", ...(detail === undefined ? {} : { detail }) };
}
