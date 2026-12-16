import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";

import type {
  ArchitectureCitation,
  BrowserArchitectureGraph,
  BrowserArchitectureProposalReview,
  BrowserGoalWorkspace,
} from "../../../../packages/web-contracts/src/index";
import { BrowserApiError } from "../api";
import { Button } from "../components/ui/button";
import { ArchitectureWorkspace } from "./ArchitectureWorkspace";
import { useArchitectureSourceUpdates } from "./architecture-source-updates";
import { pathDisplayName } from "../desktop-project-presentation";
import type { ArchitectureWorkspaceProps } from "./ArchitectureWorkspace";
import {
  goalArchitectureApi,
  type ArchitectureProposalSelection,
  selectGoalArchitectureFailureView,
} from "./goal-architecture";

type LoadState =
  | { readonly kind: "loading" }
  | {
      readonly kind: "unavailable";
      readonly explanation: string;
      /** 显示的原位置：优先取 sidecar 报告的目录，退回到 Goal 记录的执行位置。 */
      readonly path?: string;
    }
  | { readonly kind: "error"; readonly detail?: string; readonly rescan?: true }
  | {
      readonly kind: "ready";
      /** 图对应的 Goal；与当前 Goal 不同时按加载中展示，避免显示上一个 Goal 的图。 */
      readonly goalId: string;
      readonly graph: BrowserArchitectureGraph;
      /** 产生当前图的成功加载标识；同一 `goalId` 只对应一次成功结果。 */
      readonly loadId: number;
      readonly checkedCitation?: ArchitectureCitation;
      readonly refreshing: boolean;
      readonly refreshFailed: boolean;
      readonly refreshDetail?: string;
      readonly refreshRescan?: true;
    };

/** Goal 架构视图所需的目标与返回入口。 */
export interface ArchitecturePageProps {
  /** Goal 所属项目身份。 */
  readonly projectId: string;
  /** 当前选中的 Goal；架构数据按该 Goal 的执行位置读取。 */
  readonly goalId: string;
  /** Goal 列表项记录的执行位置；尚未受理或数据缺失时省略。 */
  readonly workspace?: BrowserGoalWorkspace;
  /** 返回会话视图。不可用状态只提供该返回入口，不提供重试。 */
  readonly onViewConversation: () => void;
  /** 隐藏时暂停后台源版本探测；已经选中的图与滚动仍保留。 */
  readonly visible?: boolean;
  /** Main 标题栏命令；由外壳负责暂时专注和焦点还原。 */
  readonly focusControl?: ReactNode;
  /** 专注布局造成的画布位移不写入常规浏览位置。 */
  readonly transientViewport?: boolean;
  /** 由工作台停靠签名函数预览；不在图内创建浮窗。 */
  readonly onOpenSource: ArchitectureWorkspaceProps["onOpenSource"];
  /** 聊天发起的图定位请求，重新扫描后才应用。 */
  readonly citation?: ArchitectureCitation;
  /** 显式将当前选中的架构事实添加到普通消息草稿；不发送模型请求。 */
  readonly onOpenArchitectureReference?: ArchitectureWorkspaceProps["onAddToChat"];
  readonly canPropose?: boolean;
  readonly proposal?: ArchitectureProposalSelection;
  readonly onCloseProposal?: () => void;
  readonly onDraftImplementation?: (proposal: ArchitectureProposalSelection, review: BrowserArchitectureProposalReview) => void;
}

/**
 * 显示当前 Goal 实际执行目录的架构，并标明来源。
 *
 * @remarks
 * 扫描根来自该 Goal 记录的执行位置：本地执行读取原目录，worktree 执行读取该 worktree，
 * 切换项目主目录不会改变结果。区域标题显示来源标签（`Local folder` 或 `Worktree`）与目录名，完整路径可按需查看。没有记录执行位置、或 sidecar 报告该目录已删除时显示不可用状态：说明原因、给出原
 * 位置并提供返回会话的入口，不提供重试，因为重试不会恢复目录。其他读取失败保留重试。
 *
 * 主窗口只挂载一个 Architecture 视图；切换 Goal 时按 `goalId` 递增请求令牌，迟到的旧结果
 * 直接丢弃，不会覆盖当前 Goal 的图或来源。已有成功结果后的刷新保持画布挂载。
 *
 * @example
 * ```tsx
 * <ArchitecturePage projectId={projectId} goalId={goalId} workspace={goal.execution?.workspace}
 *   onViewConversation={openChat} onOpenSource={openSource} />
 * ```
 */
export function ArchitecturePage({ projectId, goalId, workspace, onViewConversation, onOpenSource, visible = true, focusControl, transientViewport = false, citation, onOpenArchitectureReference, canPropose, proposal, onCloseProposal, onDraftImplementation }: ArchitecturePageProps) {
  const api = useMemo(() => goalArchitectureApi(projectId, goalId), [projectId, goalId]);
  const [loadState, setLoadState] = useState<LoadState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  const [proposalResult, setProposalResult] = useState<{ readonly target: ArchitectureProposalSelection;
    readonly token: number; readonly review?: BrowserArchitectureProposalReview }>();
  useEffect(() => {
    if (!proposal || !visible) return;
    const controller = new AbortController();
    api.readProposal(proposal, controller.signal).then(
      review => { if (!controller.signal.aborted) setProposalResult({ target: proposal, token: reloadToken, review }); },
      () => { if (!controller.signal.aborted) setProposalResult({ target: proposal, token: reloadToken }); },
    );
    return () => controller.abort();
  }, [api, proposal, reloadToken, visible]);
  const requestId = useRef(0);
  const workspaceMode = workspace?.mode;
  const workspaceRoot = workspace?.root;
  const workspaceProjectRoot = workspace?.projectRoot;

  useEffect(() => {
    const id = ++requestId.current;
    const current = () => requestId.current === id;
    if (workspaceMode === undefined) {
      setLoadState({
        kind: "unavailable",
        explanation: "This Goal has no execution directory yet. Its architecture becomes available after the first message.",
      });
      return;
    }
    const controller = new AbortController();
    setLoadState(currentLoad => currentLoad.kind === "ready" && currentLoad.goalId === goalId
      ? { ...currentLoad, refreshing: true, refreshFailed: false, refreshDetail: undefined, refreshRescan: undefined }
      : { kind: "loading" });
    api.readGraph(controller.signal).then(
      (graph) => {
        if (controller.signal.aborted || !current()) return;
        setLoadState({ kind: "ready", goalId, graph, loadId: id, refreshing: false, refreshFailed: false, checkedCitation: citation });
      },
      (error: unknown) => {
        if (controller.signal.aborted || !current()) return;
        setLoadState(currentLoad => describeFailure(error, currentLoad, { root: workspaceRoot, projectRoot: workspaceProjectRoot }));
      },
    );
    return () => controller.abort();
  }, [api, goalId, reloadToken, workspaceMode, workspaceProjectRoot, workspaceRoot, citation]);

  const view: LoadState = loadState.kind === "ready" && loadState.goalId !== goalId
    ? { kind: "loading" }
    : loadState;
  const sourceUpdateAvailable = useArchitectureSourceUpdates({
    readSourceRevision: api.readSourceRevision,
    graphRevision: view.kind === "ready" ? view.graph.sourceRevision : undefined,
    loadId: view.kind === "ready" ? view.loadId : undefined,
    refreshing: !visible || (view.kind === "ready" && view.refreshing),
  });
  const reload = useCallback(() => setReloadToken(value => value + 1), []);
  const comparison = proposal !== undefined && proposalResult?.target === proposal && proposalResult.token === reloadToken
    ? proposalResult : undefined;
  const freshComparison = comparison?.review && view.kind === "ready" && !view.refreshing && !view.refreshFailed
    && !sourceUpdateAvailable && comparison.review.currentRevision === view.graph.contextRevision
    && comparison.review.implementationAllowed;

  return (
    <div className="architecture-page">
      <header className="architecture-head dock-header">
        <h1>Architecture</h1>
        <div className="architecture-source">
          {workspace === undefined
            ? <span className="tag">No execution folder</span>
            : <span className="tag">{workspace.mode === "worktree" ? "Worktree" : "Local folder"}</span>}
          {workspace !== undefined && <code className="architecture-source-path" title={workspace.root}>{pathDisplayName(workspace.root)}</code>}
        </div>
        {focusControl}
      </header>
      {view.kind === "loading" && (
        <div className="ui-empty architecture-status" role="status">Scanning Goal sources.</div>
      )}
      {view.kind === "unavailable" && (
        <ArchitectureUnavailable
          explanation={view.explanation}
          {...(view.path === undefined ? {} : { path: view.path })}
          onViewConversation={onViewConversation}
        />
      )}
      {view.kind === "error" && (
        <div className="ui-empty architecture-status" role="alert">
          <p>Architecture data is unavailable.</p>
          {view.detail !== undefined && <p>{view.detail}</p>}
          <Button variant="outline" size="sm" type="button" onClick={reload}>{view.rescan ? "Re-scan" : "Retry"}</Button>
        </div>
      )}
      {view.kind === "ready" && (
        <>
          {!view.refreshing && !view.refreshFailed && citation !== undefined && view.checkedCitation === citation
            && view.graph.contextRevision !== citation.revision && (
              <div className="architecture-refresh-status architecture-refresh-error" role="alert">
                <span>This architecture reference is out of date.</span>
              </div>
            )}
          {sourceUpdateAvailable && (
            <div className="architecture-refresh-status architecture-update-available" role="status">
              <span>Architecture update available.</span>
              <Button variant="outline" size="sm" type="button" onClick={reload}>Refresh architecture</Button>
            </div>
          )}
          {view.refreshing && (
            <div className="architecture-refresh-status" role="status">
              <span>Refreshing Goal sources.</span>
            </div>
          )}
          {view.refreshFailed && (
            <div className="architecture-refresh-status architecture-refresh-error" role="alert">
              <span>
                Refresh failed. Showing the last successful scan.
                {view.refreshDetail !== undefined && (
                  <span className="architecture-refresh-detail">{view.refreshDetail}</span>
                )}
              </span>
              <Button variant="outline" size="sm" type="button" onClick={reload}>{view.refreshRescan ? "Re-scan" : "Retry"}</Button>
            </div>
          )}
          {proposal !== undefined && <section className="architecture-proposal-panel" aria-label="Architecture proposal comparison">
            <div className="architecture-proposal-head">
              <strong>{comparison?.review?.title ?? "Architecture proposal"}</strong>
              <div className="architecture-proposal-actions">
                <Button variant="ghost" size="sm" type="button" onClick={reload}>Re-scan</Button>
                <Button variant="ghost" size="sm" type="button" onClick={onCloseProposal}>Close proposal</Button>
              </div>
            </div>
            {comparison === undefined ? <p role="status">Comparing architecture…</p>
              : comparison.review === undefined ? <p role="alert">Proposal unavailable.</p>
                : <ProposalComparison review={comparison.review} />}
            {onDraftImplementation !== undefined && comparison?.review && (
              <Button variant="outline" size="sm" type="button" disabled={!freshComparison}
                onClick={() => { if (freshComparison && comparison.review) onDraftImplementation(proposal, comparison.review); }}>
                Draft implementation
              </Button>
            )}
          </section>}
          <ArchitectureWorkspace
            graph={view.graph}
            workspaceRoot={workspaceRoot}
            api={api}
            onRefresh={reload}
            onOpenSource={onOpenSource}
            canPropose={canPropose}
            onAddToChat={sourceUpdateAvailable || view.refreshing || view.refreshFailed ? undefined : onOpenArchitectureReference}
            citation={!view.refreshing && !view.refreshFailed && view.checkedCitation === citation
              && view.graph.contextRevision === citation?.revision ? citation : undefined}
            transientViewport={transientViewport}
          />
        </>
      )}
    </div>
  );
}

function ProposalComparison({ review }: { readonly review: BrowserArchitectureProposalReview }) {
  const { baseline, current } = review;
  const changed = review.baselineRevision !== review.currentRevision;
  return <>
    {changed && <p className="architecture-proposal-drift" role="status">Sources changed. This proposal is comparison-only.</p>}
    <div className="architecture-proposal-columns">
      <section aria-label="Current architecture">
        <h2>Current</h2>
        <dl className="ui-fields">
          <div><dt>Static relationships</dt><dd>{current.relationships}</dd></div>
          <div><dt>Rule violations</dt><dd>{current.ruleStatus === "loaded" ? current.actualViolations : "—"}</dd></div>
        </dl>
      </section>
      <section aria-label="Proposed virtual layers">
        <h2>Proposal <span className="tag">Virtual</span></h2>
        <dl className="ui-fields">
          <div><dt>Static relationships</dt><dd>{current.relationships}</dd></div>
          <div><dt>Cross-layer</dt><dd>{current.crossLayer}</dd></div>
          <div><dt>Outward dependencies</dt><dd>{changed ? baseline.outward + " → " : ""}{current.outward}</dd></div>
          <div><dt>Unassigned relationships</dt><dd>{current.unranked}</dd></div>
        </dl>
        <ol className="architecture-proposal-layers">
          {review.layers.map(({ name, components }) => (
            <li key={name}><strong>{name}</strong><span>{components.join(" · ")}</span></li>
          ))}
        </ol>
      </section>
    </div>
    {review.missing.length > 0 && <p className="architecture-proposal-drift" role="status">Missing: {review.missing.join(", ")}</p>}
  </>;
}

/**
 * 执行目录已不存在时的不可用状态。
 *
 * @remarks
 * 显示原因与 sidecar 报告的原位置，只提供返回会话的入口。不提供重试，因为重试不会恢复
 * 已从磁盘删除的目录。
 *
 * @example
 * ```tsx
 * <ArchitectureUnavailable explanation="The execution directory for this Goal is missing."
 *   path="/Users/me/repo" onViewConversation={() => setView("conversation")} />
 * ```
 */
export function ArchitectureUnavailable({ explanation, path, onViewConversation }: {
  /** 说明为什么无法读取架构。 */
  readonly explanation: string;
  /** 原位置的绝对路径；没有记录时省略。 */
  readonly path?: string;
  /** 返回到该 Goal 的会话视图。 */
  readonly onViewConversation: () => void;
}) {
  return (
    <div className="architecture-unavailable" role="status">
      <AlertTriangle size={22} aria-hidden="true" />
      <h2>Architecture unavailable</h2>
      <p>{explanation}</p>
      {path !== undefined && <code className="architecture-source-path">{path}</code>}
      <Button variant="outline" size="sm" type="button" onClick={onViewConversation}>View conversation</Button>
    </div>
  );
}

/** 把一次架构读取失败转换成展示状态；已成功加载时保留结果并标记刷新失败。 */
function describeFailure(
  error: unknown,
  current: LoadState,
  location: { readonly root?: string; readonly projectRoot?: string },
): LoadState {
  const view = selectGoalArchitectureFailureView(error, location);
  if (view.kind === "unavailable") return view;
  return current.kind === "ready"
    ? { ...current, refreshing: false, refreshFailed: true, refreshDetail: view.detail, refreshRescan: view.rescan }
    : view;
}
