import {
  acceptedCommandBinding,
  browserArchitectureGraphBinding,
  browserArchitectureProposalReviewBinding,
  browserGoalDirectoryPageBinding, browserGoalFileInvalidationBinding, browserGoalFileEditorBinding, browserGoalFileTextBinding, browserGoalFunctionSourceBinding,
  browserArchitectureMetricsRefreshStatusBinding,
  browserArchitectureReferencePreviewBinding,
  browserArchitectureSourceRevisionBinding,
  browserActionReviewResultBinding,
  browserActivityPageBinding,
  browserControlReceiptBinding,
  browserCreateSessionResultBinding,
  browserGoalListBinding,
  browserGoalVerificationBinding,
  browserGoalEventBinding,
  browserGoalSessionEnvelopeBinding,
  browserGoalSessionStateEnvelopeBinding,
  browserInteractionDetailResultBinding,
  browserModelCatalogBinding,
  browserModelSourcesBinding,
  browserModelInputDetailBinding,
  browserRunSpecContentBinding,
  browserRunChangesBinding, browserRunChangeFileBinding,
  browserModelInputsBinding,
  browserModelPreferenceResultBinding,
  browserPermissionExemptionResultBinding,
  browserPermissionProfileResultBinding,
  browserProviderConnectionTestResultBinding,
  browserProviderModelsBinding,
  browserSettingsReadResultBinding,
  browserSettingsWriteResultBinding,
  browserSkillCatalogBinding,
  browserSessionInputQueryResultBinding,
  browserSessionInputResultBinding,
  browserProgramActivityDetailBinding,
  browserTrajectoryDetailBinding,
  browserTrajectoryPageBinding,
  browserTrajectoryRunsBinding,
  browserTrajectoryTimelineBinding,
  browserWorkspaceContextBinding,
  isOkResponse,
  isNullableSafeInteger,
  isRecord,
  sessionMetricsSnapshotBinding,
  type AcceptedCommand,
  type BrowserArchitectureDependencyKind,
  type BrowserArchitectureGraph,
  type BrowserArchitectureSourceRevision,
  type BrowserArchitectureMetricsRefreshStatus,
  type BrowserArchitectureReferencePreview,
  type BrowserActionReviewCommand,
  type BrowserActionReviewResult,
  type BrowserActivityPage,
  type BrowserActivityQuery,
  type BrowserControlIntentCommand,
  type BrowserControlReceipt,
  type BrowserCreateSessionCommand,
  type BrowserCreateSessionResult,
  type BrowserGoalList,
  type BrowserGoalListItem,
  type BrowserGoalEvent,
  type BrowserGoalFileSaveInput,
  type BrowserGoalFileInvalidation,
  type BrowserGoalSupervisorCommand,
  type BrowserGoalSession,
  type BrowserGoalSessionState,
  type BrowserInteractionDetailResult,
  type BrowserModelCatalog,
  type BrowserModelSources,
  type BrowserModelInputDetail,
  type BrowserRunSpecContent,
  type BrowserModelInputs,
  type BrowserPermissionExemptionResult,
  type BrowserPermissionExemptionRevokeCommand,
  type BrowserPermissionProfileResult,
  type BrowserProviderConnectionTestResult,
  type BrowserProviderModelQuery,
  type BrowserProviderModels,
  type BrowserSettings,
  type BrowserSettingsDiagnostic,
  type BrowserSettingsError,
  type BrowserSettingsWriteInput,
  type BrowserSettingsWriteResult,
  type BrowserSkillCatalog,
  type BrowserSessionInputCommand,
  type BrowserSessionInputQueryResult,
  type BrowserSessionInputResult,
  type BrowserSessionState,
  type BrowserTrajectoryDetail,
  type BrowserTrajectoryEntry,
  type BrowserTrajectoryPage,
  type BrowserTrajectoryRuns,
  type BrowserTrajectoryTimeline,
  type BrowserWorkspaceContext,
  type ContractBinding,
  type ContractDiagnostic,
  type SessionMetricsSnapshot,
} from "../../../packages/web-contracts/src/index";
import { apiUrl, projectApiPath, readAccessToken } from "./api-connection";

export const PROJECT_FILE_SAVED = "lazygoal:project-file-saved";
import { readSseMessages } from "./sse";
import { isStopIntent, matchesStopReceipt, STOP_SUBMIT_TIMEOUT_MS } from "./control/stop-intent";

export { readAccessToken, subscribeAccessToken } from "./api-connection";

/**
 * 构造某个 Goal 架构数据的项目作用域路径。
 *
 * @param projectId - Goal 所属项目身份。
 * @param goalId - 目标 Goal 的稳定标识。
 * @param suffix - 架构路由内的子路径，例如 `/source-revision`；读取图本身时为空串。
 * @returns 带项目前缀与 Goal 段落的完整路径。
 * @example
 * ```ts
 * goalArchitecturePath("project-1", "goal-1", ""); // "/api/projects/project-1/api/goals/goal-1/architecture"
 * ```
 */
function goalArchitecturePath(projectId: string, goalId: string, suffix: string): string {
  return projectApiPath(
    projectId,
    `/api/goals/${encodeURIComponent(goalId)}/architecture${suffix}`,
  );
}

/**
 * 浏览器 API 请求失败时携带的稳定错误码与可选的服务端诊断。
 *
 * @remarks
 * `detail` 对应响应体的 `message`，`directory` 对应响应体的 `directory`。目录缺失类失败
 * 用 `directory` 报告原位置的绝对路径，界面据此指出 Goal 的执行目录已不存在。
 *
 * @example
 * ```ts
 * try {
 *   await browserApi.readGoalArchitecture(projectId, goalId);
 * } catch (error) {
 *   if (error instanceof BrowserApiError) console.log(error.code, error.directory);
 * }
 * ```
 */
export class BrowserApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly refresh: boolean,
    /** 服务端返回的面向用户的诊断；只在响应包含 `message` 时提供。 */
    readonly detail?: string,
    /** 服务端报告的原位置绝对路径；只在响应包含 `directory` 时提供。 */
    readonly directory?: string,
    /** 单个超限源码在已授权执行目录下的相对位置。 */
    readonly architectureSourcePath?: string,
  ) {
    super(code);
    this.name = "BrowserApiError";
  }
}

export const browserApi = {
  get hasAccessToken(): boolean {
    return readAccessToken().length > 0;
  },

  chatGPTPlan(signal?: AbortSignal, method: "GET" | "PATCH" | "DELETE" = "GET",supervision=false) {
    return requestJson(supervision?"/api/supervision/login":"/api/providers/chatgpt-plan", isChatGPTPlanState, signal, { method });
  },

  refreshChatGPTPlanModels(supervision=false) {
    return requestJson(supervision?"/api/supervision/login/models":"/api/providers/chatgpt-plan/models", isChatGPTPlanState, undefined, { method: "POST" });
  },

  startChatGPTPlan(supervision=false) {
    return requestJson(supervision?"/api/supervision/login":"/api/providers/chatgpt-plan", (value): value is { authorizationURL: string } =>
      isRecord(value) && typeof value.authorizationURL === "string", undefined, { method: "POST" });
  },

  /** 读取目标项目的 Goal 目录；省略项目时沿用当前工作区。 */
  listGoals(signal?: AbortSignal, projectId?: string): Promise<BrowserGoalList> {
    const path = projectId === undefined ? "/api/goals" : projectApiPath(projectId, "/api/goals");
    return requestContract(path, browserGoalListBinding, signal);
  },

  /**
   * 提交一条统一控制意图。
   *
   * @remarks
   * 拒绝与未知结果同样携带收据；只有网络失败或无法解析响应时才本地归为
   * `unknown`，不把传输失败当作已受理。
   *
   * @param intent - 已冻结的控制意图。
   * @param projectId - 显式目标项目；省略时沿用当前工作区。
   * @returns 服务端受理收据，或稳定的本地 `unknown`。
   * @example
   * ```ts
   * const receipt = await browserApi.submitControl(intent);
   * ```
   */
  async submitControl(intent: BrowserControlIntentCommand, projectId?: string): Promise<BrowserControlReceipt> {
    const path = projectId === undefined ? "/api/control" : projectApiPath(projectId, "/api/control");
    let value: unknown;
    try {
      const response = await fetch(apiUrl(path), {
        method: "POST",
        headers: authorizedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(intent),
        ...(isStopIntent(intent) ? { signal: AbortSignal.timeout(STOP_SUBMIT_TIMEOUT_MS) } : {}),
      });
      if (isStopIntent(intent) && response.status >= 500) return { intentId: intent.intentId, status: "unknown" };
      value = await response.json();
    } catch {
      return { intentId: intent.intentId, status: "unknown" };
    }
    const result = browserControlReceiptBinding.read(value, "strip");
    if (!result.ok || result.data.intentId !== intent.intentId) return { intentId: intent.intentId, status: "unknown" };
    if (isStopIntent(intent) && (result.data.status === "accepted" || result.data.status === "existing")) {
      const outcome = result.data.result;
      if (outcome.kind !== "session_input" || !outcome.result.ok || !matchesStopReceipt(intent, outcome.result.receipt)) {
        return { intentId: intent.intentId, status: "unknown" };
      }
    }
    reportWireDiagnostic(result.diagnostic);
    return result.data;
  },

  setGoalArchived(goalId: string, archived: boolean): Promise<{ readonly ok: true }> {
    return postJson(`/api/goals/${encodeURIComponent(goalId)}/archive`, { archived }, isOkResponse);
  },

  deleteGoal(goalId: string): Promise<{ readonly ok: true }> {
    return requestJson(`/api/goals/${encodeURIComponent(goalId)}`, isOkResponse, undefined, { method: "DELETE" });
  },

  readGoal(goalId: string, signal?: AbortSignal): Promise<BrowserGoalSession> {
    return this.readGoalSession(goalId, signal).then((body) => body.goal);
  },

  /** 读取会话视图与 Runtime 安全会话投影（队列、暂停、提交修订、是否需要恢复）。 */
  async readGoalSession(goalId: string, signal?: AbortSignal): Promise<{ goal: BrowserGoalSession; session?: BrowserSessionState }> {
    const body = await requestContract(`/api/goals/${encodeURIComponent(goalId)}`, browserGoalSessionEnvelopeBinding, signal);
    return {
      goal: body.goal,
      ...(body.session === undefined ? {} : { session: body.session }),
    };
  },

  /**
   * 读取不含历史正文、步骤或阶段的窄 Goal 状态及安全 Runtime 会话元数据。
   *
   * @param goalId - 要读取的稳定 Goal 标识。
   * @param signal - 可选取消信号；取消只中止本次浏览器读取。
   * @returns 窄 Goal 状态及可选的 Runtime 会话元数据，不包含完整历史。
   * @throws HTTP 请求失败或响应不符合当前 wire 契约时抛出 `BrowserApiError` 或协议错误。
   * @example
   * ```ts
   * const { goal } = await browserApi.readGoalSessionState(goalId, signal);
   * ```
   */
  async readGoalSessionState(goalId: string, signal?: AbortSignal): Promise<{ goal: BrowserGoalSessionState; session?: BrowserSessionState }> {
    const body = await requestContract(`/api/goals/${encodeURIComponent(goalId)}?view=state`, browserGoalSessionStateEnvelopeBinding, signal);
    return {
      goal: body.goal,
      ...(body.session === undefined ? {} : { session: body.session }),
    };
  },

  /**
   * 按服务端固定水位读取有界的正文与安全 Activity 来源。
   *
   * @param goalId - 要读取的稳定 Goal 标识。
   * @param query - 可选 Run 筛选、同一窗口的前／后 cursor 与页大小；服务端默认 50、最大 100。
   * @param signal - 可选取消信号；取消只中止本次浏览器读取。
   * @returns 一页安全 Activity DTO 及固定水位、范围和后续 cursor；不自动读取其它页。
   * @throws HTTP 请求失败、cursor 被服务端拒绝或响应不符合当前 wire 契约时抛出错误。
   * @example
   * ```ts
   * const page = await browserApi.readGoalActivity(goalId, { limit: 50 }, signal);
   * ```
   */
  readGoalActivity(goalId: string, query: BrowserActivityQuery = {}, signal?: AbortSignal): Promise<BrowserActivityPage> {
    const params = new URLSearchParams();
    if (query.runId !== undefined) params.set("runId", query.runId);
    if (query.before !== undefined) params.set("before", query.before);
    if (query.after !== undefined) params.set("after", query.after);
    if (query.limit !== undefined) params.set("limit", String(query.limit));
    const suffix = params.size === 0 ? "" : `?${params.toString()}`;
    return requestContract(`/api/goals/${encodeURIComponent(goalId)}/activity${suffix}`, browserActivityPageBinding, signal);
  },

  modelInputs(goalId: string, runId: string, offset = 0, signal?: AbortSignal, query = ""): Promise<BrowserModelInputs> {
    return requestContract(`/api/goals/${encodeURIComponent(goalId)}/model-inputs?runId=${encodeURIComponent(runId)}&offset=${offset}&q=${encodeURIComponent(query)}`, browserModelInputsBinding, signal, {}, undefined, data => isNullableSafeInteger(data.nextOffset) && Number.isSafeInteger(data.committedThroughSequence));
  },
  modelInput(goalId: string, runId: string, callId: string, signal?: AbortSignal): Promise<BrowserModelInputDetail> {
    return requestContract(`/api/goals/${encodeURIComponent(goalId)}/model-inputs?runId=${encodeURIComponent(runId)}&callId=${encodeURIComponent(callId)}`, browserModelInputDetailBinding, signal);
  },
  specDraft(goalId: string, runId: string, signal?: AbortSignal): Promise<BrowserRunSpecContent> {
    return requestContract(`/api/goals/${encodeURIComponent(goalId)}/spec-drafts/${encodeURIComponent(runId)}`, browserRunSpecContentBinding, signal);
  },
  /** 读取当前授权目录的技能元数据；正文不进入浏览器。 */
  readRuntimeSkills(projectId: string, goalId: string | undefined, signal?: AbortSignal): Promise<BrowserSkillCatalog> {
    const path = goalId === undefined ? "/api/skills" : `/api/goals/${encodeURIComponent(goalId)}/skills`;
    return requestContract(projectApiPath(projectId, path), browserSkillCatalogBinding, signal, { cache: "no-store" });
  },
  goalDirectory(projectId: string, goalId: string, path: string, cursor?: string, signal?: AbortSignal) {
    const params = new URLSearchParams({ path });
    if (cursor !== undefined) params.set("cursor", cursor);
    return requestContract(projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/files/directory?${params}`), browserGoalDirectoryPageBinding, signal, { cache: "no-store" });
  },
  async *goalFileChanges(projectId: string, goalId: string, query: URLSearchParams, signal: AbortSignal): AsyncGenerator<BrowserGoalFileInvalidation> {
    const response = await fetch(apiUrl(projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/files/changes?${query}`)), {
      headers: authorizedHeaders({ accept: "text/event-stream" }), cache: "no-store", signal,
    });
    if (!response.ok) throw await responseError(response);
    if (response.body === null) throw new Error("file_changes_missing_body");
    for await (const message of readSseMessages(response.body, signal)) {
      if (message.event !== "invalidate") continue;
      const result = browserGoalFileInvalidationBinding.read(parseSseJson(message.data, "invalid_file_change"), "reject");
      if (!result.ok) throw new Error("invalid_file_change");
      yield result.data;
    }
  },

  /** 仅按打开审阅时的项目、Goal、Run 与提交水位取证；不从当前文件推断历史。 */
  runChanges(projectId: string, goalId: string, runId: string, through: number, signal?: AbortSignal) {
    const url = `/api/goals/${encodeURIComponent(goalId)}/runs/${encodeURIComponent(runId)}/changes?through=${through}`;
    return requestContract(projectApiPath(projectId, url), browserRunChangesBinding, signal, { cache: "no-store" }, undefined,
      data => data.goalId === goalId && data.runId === runId && data.committedThroughSequence === through);
  },
  runChangeFile(projectId: string, goalId: string, runId: string, through: number, path: string, signal?: AbortSignal) {
    const params = new URLSearchParams({ through: String(through), path });
    const url = `/api/goals/${encodeURIComponent(goalId)}/runs/${encodeURIComponent(runId)}/changes/file?${params}`;
    return requestContract(projectApiPath(projectId, url), browserRunChangeFileBinding, signal, { cache: "no-store" }, undefined,
      data => data.goalId === goalId && data.runId === runId && data.committedThroughSequence === through && data.path === path);
  },
  goalVerification(projectId: string, goalId: string, runId: string, signal?: AbortSignal) {
    const path = projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/verification`);
    return requestContract(path, browserGoalVerificationBinding, signal, { cache: "no-store" }, undefined,
      data => data.goalId === goalId && data.currentRunId === runId);
  },
  goalFileText(projectId: string, goalId: string, path: string, signal?: AbortSignal) {
    return requestContract(projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/files/text?${new URLSearchParams({ path })}`), browserGoalFileTextBinding, signal, { cache: "no-store" });
  },
  goalFileEditor(projectId: string, goalId: string, path: string, signal?: AbortSignal) {
    return requestContract(projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/files/editor?${new URLSearchParams({ path })}`), browserGoalFileEditorBinding, signal, { cache: "no-store" });
  },
  saveGoalFile(projectId: string, goalId: string, path: string, input: BrowserGoalFileSaveInput) {
    return requestContract(projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/files/editor?${new URLSearchParams({ path })}`), browserGoalFileEditorBinding, undefined, {
      method: "PUT", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify(input),
    }).then(saved => {
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent(PROJECT_FILE_SAVED, { detail: projectId }));
      }
      return saved;
    });
  },
  goalFilePrevious(projectId: string, goalId: string, path: string, signal?: AbortSignal) {
    return requestContract(projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/files/previous?${new URLSearchParams({ path })}`), browserGoalFileTextBinding, signal, { cache: "no-store" });
  },
  goalFunctionSource(projectId: string, goalId: string, path: string, anchor: string, signal?: AbortSignal) {
    return requestContract(projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/files/function?${new URLSearchParams({ path, anchor })}`), browserGoalFunctionSourceBinding, signal, { cache: "no-store" });
  },
  trajectoryRuns(goalId: string, offset = 0, signal?: AbortSignal): Promise<BrowserTrajectoryRuns> {
    return requestContract(`/api/goals/${encodeURIComponent(goalId)}/trajectory/runs?offset=${offset}`, browserTrajectoryRunsBinding, signal, {}, undefined, data => isNullableSafeInteger(data.nextOffset));
  },

  trajectory(goalId: string, query: URLSearchParams, signal?: AbortSignal): Promise<BrowserTrajectoryPage> {
    return requestContract(`/api/goals/${encodeURIComponent(goalId)}/trajectory?${query}`, browserTrajectoryPageBinding, signal, {}, undefined,
      data => (data.previousCursor === null || typeof data.previousCursor === "string")
        && (data.nextCursor === null || typeof data.nextCursor === "string")
        && Number.isSafeInteger(data.committedThroughSequence)
        && isNullableSafeInteger(data.locatedSequence));
  },

  trajectoryTimeline(goalId: string, runId: string, watermark?: number, bucketSize = 100, signal?: AbortSignal): Promise<BrowserTrajectoryTimeline> {
    const params = new URLSearchParams({ runId, bucketSize: String(bucketSize) });
    if (watermark !== undefined) params.set("watermark", String(watermark));
    return requestContract(`/api/goals/${encodeURIComponent(goalId)}/trajectory/timeline?${params}`, browserTrajectoryTimelineBinding, signal);
  },

  programActivityDetail(projectId: string, goalId: string, runId: string, sequence: number, watermark: number, signal?: AbortSignal) {
    const query = new URLSearchParams({ runId, watermark: String(watermark) });
    const path = `/api/goals/${encodeURIComponent(goalId)}/trajectory/events/${sequence}/program?${query}`;
    return requestContract(projectApiPath(projectId, path), browserProgramActivityDetailBinding, signal, { cache: "no-store" });
  },

  trajectoryDetail(goalId: string, runId: string, sequence: number, watermark?: number, signal?: AbortSignal, projectId?: string): Promise<BrowserTrajectoryDetail> {
    const params = new URLSearchParams({ runId });
    if (watermark !== undefined) params.set("watermark", String(watermark));
    const path = `/api/goals/${encodeURIComponent(goalId)}/trajectory/events/${sequence}?${params}`;
    return requestContract(projectId ? projectApiPath(projectId, path) : path, browserTrajectoryDetailBinding, signal);
  },

  readMetrics(goalId: string, signal?: AbortSignal): Promise<SessionMetricsSnapshot> {
    return requestContract(`/goals/${encodeURIComponent(goalId)}/metrics`, sessionMetricsSnapshotBinding, signal);
  },

  async *metrics(goalId: string, signal: AbortSignal): AsyncGenerator<SessionMetricsSnapshot> {
    const response = await fetch(apiUrl(`/goals/${encodeURIComponent(goalId)}/metrics/stream`), {
      headers: authorizedHeaders({ accept: "text/event-stream" }), signal,
    });
    if (!response.ok) throw await responseError(response);
    if (response.body === null) throw new Error("metrics_stream_missing_body");
    for await (const message of readSseMessages(response.body, signal)) {
      if (message.event === "error") throw new Error("metrics_unavailable");
      if (message.event !== "snapshot") continue;
      const value = parseSseJson(message.data, "invalid_metrics_response");
      const result = sessionMetricsSnapshotBinding.read(value, "strip");
      if (!result.ok) throw new Error("invalid_metrics_response");
      reportWireDiagnostic(result.diagnostic);
      yield result.data;
    }
  },

  createGoal(command: BrowserCreateSessionCommand): Promise<BrowserCreateSessionResult> {
    return postContract("/api/goals", command, browserCreateSessionResultBinding);
  },

  /** 受理一条统一会话输入；新受理与既有收据都以收据核验。 */
  submitInput(goalId: string, input: BrowserSessionInputCommand): Promise<BrowserSessionInputResult> {
    return postContract(`/api/goals/${encodeURIComponent(goalId)}/inputs`, input, browserSessionInputResultBinding);
  },

  /** 按身份查询持久化收据；未找到与读取失败明确区分。 */
  readInputReceipt(goalId: string, inputId: string, signal?: AbortSignal): Promise<BrowserSessionInputQueryResult> {
    return requestContract(
      `/api/goals/${encodeURIComponent(goalId)}/inputs/${encodeURIComponent(inputId)}`,
      browserSessionInputQueryResultBinding,
      signal,
    );
  },

  listModels(target?: { goalId?: string; runId?: string; name?: string }, signal?: AbortSignal): Promise<BrowserModelCatalog> {
    const params = new URLSearchParams();
    if (target?.runId !== undefined) params.set("runId", target.runId);
    if (target?.name !== undefined) params.set("name", target.name);
    const query = params.size === 0 ? "" : `?${params.toString()}`;
    const path = target?.goalId === undefined
      ? `/api/models${query}`
      : `/api/goals/${encodeURIComponent(target.goalId)}/models${query}`;
    return readModelDirectory(path, browserModelCatalogBinding, signal);
  },

  listModelSources(target?: { goalId: string; runId: string }, signal?: AbortSignal): Promise<BrowserModelSources> {
    const params = new URLSearchParams({ view: "sources" });
    if (target !== undefined) params.set("runId", target.runId);
    const path = target === undefined ? "/api/models" : `/api/goals/${encodeURIComponent(target.goalId)}/models`;
    return readModelDirectory(`${path}?${params}`, browserModelSourcesBinding, signal);
  },

  async setModelPreference(modelId: string, name?: string): Promise<{ readonly ok: true; readonly modelId: string }> {
    const result = await postContract("/api/project/model-preference", {
      modelId,
      ...(name === undefined ? {} : { name }),
    }, browserModelPreferenceResultBinding);
    if (!result.ok) throw new Error("invalid_api_response");
    return result;
  },

  fetchProviderModels(input: BrowserProviderModelQuery, signal?: AbortSignal): Promise<BrowserProviderModels> {
    return requestProviderModels(input, signal);
  },

  testProvider(connectionName: string, signal?: AbortSignal): Promise<BrowserProviderConnectionTestResult> {
    return requestContract(`/api/providers/${encodeURIComponent(connectionName)}/test`, browserProviderConnectionTestResultBinding, signal, { method: "POST" });
  },

  /**
   * 读取设置文件的脱敏投影。
   *
   * @param signal - 取消信号；取消时请求被中止。
   * @returns 当前设置；凭据只以 `hasApiKey` 与 `apiKeyMask` 表达。
   * @throws {@link BrowserApiError} 服务端返回非 2xx 时携带稳定错误码；响应含明文凭据时抛出 `invalid_api_response`。
   */
  async getSettings(signal?: AbortSignal): Promise<BrowserSettings> {
    const result = await requestContract("/api/settings", browserSettingsReadResultBinding, signal, {}, hasNoPlaintextSettingsCredential);
    // 路由把失败映射为非 2xx；2xx 内的失败信封视为违反接口约定。
    if (!result.ok) throw new Error("invalid_api_response");
    return result.settings;
  },

  /**
   * 按字段路径提交设置修改。
   *
   * @remarks
   * 设置失败以非 2xx 状态返回，但失败体不带 `ok` 字段，因此这里直接读取状态与错误码，
   * 并保留 `settings_invalid` 附带的可定位诊断。传输层失败仍抛出。
   *
   * @param input - 预期版本令牌与字段路径编辑；省略 `value` 表示删除该字段。
   * @returns 成功时的新版本令牌，失败时的稳定错误码与可定位诊断。
   * @throws {@link BrowserApiError} 无法归类为设置失败的非 2xx 响应。
   */
  async writeSettings(input: BrowserSettingsWriteInput): Promise<BrowserSettingsWriteResult> {
    const response = await fetch(apiUrl("/api/settings"), {
      method: "PATCH",
      headers: authorizedHeaders({ "content-type": "application/json" }),
      body: JSON.stringify(input),
    });
    const value: unknown = await response.json().catch(() => undefined);
    if (response.ok) {
      const result = browserSettingsWriteResultBinding.read(value, "strip");
      if (!result.ok) throw new Error("invalid_api_response");
      reportWireDiagnostic(result.diagnostic);
      return result.data;
    }
    if (isRecord(value) && isSettingsErrorCode(value.error)) {
      const diagnostics = readSettingsDiagnostics(value.diagnostics);
      return { ok: false, error: value.error, ...(diagnostics === undefined ? {} : { diagnostics }) };
    }
    throw new BrowserApiError(
      isRecord(value) && typeof value.error === "string" ? value.error : "request_failed",
      response.status,
      isRecord(value) && value.refresh === true,
    );
  },

  promoteSupervisor(
    goalId: string,
    command: BrowserGoalSupervisorCommand,
  ): Promise<AcceptedCommand> {
    return postContract(
      `/api/goals/${encodeURIComponent(goalId)}/supervisor`,
      command,
      acceptedCommandBinding,
    );
  },

  releaseSupervisor(
    goalId: string,
    command: BrowserGoalSupervisorCommand,
  ): Promise<AcceptedCommand> {
    return requestContract(
      `/api/goals/${encodeURIComponent(goalId)}/supervisor`,
      acceptedCommandBinding,
      undefined,
      {
        method: "DELETE",
        headers: authorizedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(command),
      },
    );
  },

  /**
   * 按稳定交互引用读取完整审阅内容；读取失败与过期引用不改变等待。
   *
   * @remarks 稳定拒绝（旧 Goal／Run／引用、详情不可用）作为读取结果返回，使界面能区分
   * 「请求已变化」与网络失败；只有违反 wire 契约的响应才抛错。
   */
  async readInteractionDetail(goalId: string, runId: string, interactionId: string): Promise<BrowserInteractionDetailResult> {
    const response = await fetch(
      apiUrl(`/api/goals/${encodeURIComponent(goalId)}/interaction-details?runId=${encodeURIComponent(runId)}&interactionId=${encodeURIComponent(interactionId)}`),
      { headers: authorizedHeaders() },
    );
    if (!response.ok) {
      const error = await responseError(response);
      switch (error.code) {
        case "goal_not_found":
        case "stale_run":
        case "interaction_not_waiting":
        case "interaction_mismatch":
          return { ok: false, error: error.code };
        default:
          return { ok: false, error: "interaction_details_unavailable" };
      }
    }
    const value: unknown = await response.json();
    const result = browserInteractionDetailResultBinding.read(value, "strip");
    if (!result.ok) throw new Error("invalid_api_response");
    reportWireDiagnostic(result.diagnostic);
    return result.data;
  },

  /**
   * 只读预检同一工具的最终参数与实际权限范围。
   *
   * @remarks 预检不保存批准、不解除等待；失败作为稳定拒绝返回，界面据此保留草稿。
   */
  async reviewActionApproval(
    goalId: string,
    command: BrowserActionReviewCommand,
  ): Promise<BrowserActionReviewResult> {
    const response = await fetch(
      apiUrl(`/api/goals/${encodeURIComponent(goalId)}/action-reviews`),
      {
        method: "POST",
        headers: authorizedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(command),
      },
    );
    if (!response.ok) {
      const error = await responseError(response);
      switch (error.code) {
        case "goal_not_found":
        case "stale_run":
        case "action_not_waiting":
        case "action_id_mismatch":
        case "tool_not_found":
        case "invalid_tool_input":
        case "scope_unavailable":
        case "sandbox_scope_unavailable":
          return { ok: false, error: error.code };
        default:
          return { ok: false, error: "review_unavailable" };
      }
    }
    const value: unknown = await response.json();
    const result = browserActionReviewResultBinding.read(value, "strip");
    if (!result.ok) throw new Error("invalid_api_response");
    reportWireDiagnostic(result.diagnostic);
    return result.data;
  },

  listPermissionExemptions(goalId: string, runId: string): Promise<BrowserPermissionExemptionResult> {
    return requestContract(
      `/api/goals/${encodeURIComponent(goalId)}/exemptions?runId=${encodeURIComponent(runId)}`,
      browserPermissionExemptionResultBinding,
    );
  },

  revokePermissionExemption(
    goalId: string,
    command: BrowserPermissionExemptionRevokeCommand,
  ): Promise<BrowserPermissionExemptionResult> {
    return requestContract(
      `/api/goals/${encodeURIComponent(goalId)}/exemptions/${encodeURIComponent(command.exemptionId)}`,
      browserPermissionExemptionResultBinding,
      undefined,
      {
        method: "DELETE",
        headers: authorizedHeaders({ "content-type": "application/json" }),
        body: JSON.stringify({ runId: command.runId }),
      },
    );
  },

  getPermissionProfile(): Promise<BrowserPermissionProfileResult> {
    return requestContract("/api/project/permission-profile", browserPermissionProfileResultBinding);
  },

  readWorkspace(signal?: AbortSignal): Promise<BrowserWorkspaceContext> {
    return requestContract("/api/project/workspace", browserWorkspaceContextBinding, signal);
  },

  readArchitecture(signal?: AbortSignal): Promise<BrowserArchitectureGraph> {
    return requestContract("/api/project/architecture", browserArchitectureGraphBinding, signal);
  },

  /**
   * 读取某个 Goal 实际执行目录的架构图。
   *
   * @remarks
   * 扫描根由 sidecar 按该 Goal 记录的执行位置决定：本地执行读取原目录，worktree 执行读取
   * 该 worktree。调用方显式给出项目与 Goal，因此切换项目或主目录不会把请求指向别的位置。
   *
   * @param projectId - Goal 所属项目身份。
   * @param goalId - 目标 Goal 的稳定标识。
   * @param signal - 中止尚未完成的读取。
   * @throws 执行目录已不存在时以 `architecture_source_missing` 拒绝并带 `directory` 原位置；
   *   其他失败由 `BrowserApiError.code` 区分。
   * @example
   * ```ts
   * const graph = await browserApi.readGoalArchitecture("project-1", "goal-1");
   * ```
   */
  readGoalArchitecture(
    projectId: string,
    goalId: string,
    signal?: AbortSignal,
  ): Promise<BrowserArchitectureGraph> {
    return requestContract(goalArchitecturePath(projectId, goalId, ""), browserArchitectureGraphBinding, signal);
  },

  /** 读取已提交提案与同一 Goal 当前扫描的只读对照。 */
  readGoalArchitectureProposal(projectId: string, goalId: string, runId: string, sequence: number, signal?: AbortSignal) {
    const query = new URLSearchParams({ runId, sequence: String(sequence) });
    return requestContract(goalArchitecturePath(projectId, goalId, "/proposal?" + query),
      browserArchitectureProposalReviewBinding, signal);
  },

  /**
   * 读取某个 Goal 执行目录当前源码版本。
   *
   * @param projectId - Goal 所属项目身份。
   * @param goalId - 目标 Goal 的稳定标识。
   * @param signal - 中止尚未完成的读取。
   * @throws 执行目录已不存在时以 `architecture_source_missing` 拒绝并带 `directory` 原位置。
   * @example
   * ```ts
   * const revision = await browserApi.readGoalArchitectureSourceRevision("project-1", "goal-1");
   * ```
   */
  readGoalArchitectureSourceRevision(
    projectId: string,
    goalId: string,
    signal?: AbortSignal,
  ): Promise<BrowserArchitectureSourceRevision> {
    return requestContract(
      goalArchitecturePath(projectId, goalId, "/source-revision"),
      browserArchitectureSourceRevisionBinding,
      signal,
    );
  },

  /**
   * 读取某个 Goal 执行目录中两个源文件之间第一处依赖的只读源码预览。
   *
   * @param projectId - Goal 所属项目身份。
   * @param goalId - 目标 Goal 的稳定标识。
   * @param from - 导入、调用或声明方源文件的仓库相对 POSIX 路径。
   * @param to - 被导入方、命令所在或模块源文件的仓库相对 POSIX 路径。
   * @param signal - 中止尚未完成的读取。
   * @param kind - 要定位的边类型；普通导入省略。
   * @example
   * ```ts
   * const preview = await browserApi.readGoalArchitectureReference("project-1", "goal-1", "a.ts", "b.ts");
   * ```
   */
  readGoalArchitectureReference(
    projectId: string,
    goalId: string,
    from: string,
    to: string,
    signal?: AbortSignal,
    kind?: BrowserArchitectureDependencyKind,
  ): Promise<BrowserArchitectureReferencePreview> {
    const params = new URLSearchParams({ from, to });
    if (kind !== undefined) params.set("kind", kind);
    return requestContract(
      `${goalArchitecturePath(projectId, goalId, "/reference")}?${params.toString()}`,
      browserArchitectureReferencePreviewBinding,
      signal,
    );
  },

  /**
   * 为某个 Goal 执行目录中的一个范围启动指标采集。
   *
   * @param projectId - Goal 所属项目身份。
   * @param goalId - 目标 Goal 的稳定标识。
   * @param scope - 可采集组件的稳定身份，例如 `packages/runtime`。
   * @example
   * ```ts
   * await browserApi.startGoalArchitectureMetricsRefresh("project-1", "goal-1", "packages/runtime");
   * ```
   */
  startGoalArchitectureMetricsRefresh(
    projectId: string,
    goalId: string,
    scope: string,
  ): Promise<BrowserArchitectureMetricsRefreshStatus> {
    return postContract(
      goalArchitecturePath(projectId, goalId, "/metrics/refresh"),
      { scope },
      browserArchitectureMetricsRefreshStatusBinding,
    );
  },

  /**
   * 读取某个 Goal 执行目录中一个范围最近的指标采集状态。
   *
   * @param projectId - Goal 所属项目身份。
   * @param goalId - 目标 Goal 的稳定标识。
   * @param scope - 可采集组件的稳定身份。
   * @param signal - 中止尚未完成的读取。
   * @example
   * ```ts
   * const status = await browserApi.readGoalArchitectureMetricsRefresh("project-1", "goal-1", "packages/runtime");
   * ```
   */
  readGoalArchitectureMetricsRefresh(
    projectId: string,
    goalId: string,
    scope: string,
    signal?: AbortSignal,
  ): Promise<BrowserArchitectureMetricsRefreshStatus> {
    const params = new URLSearchParams({ scope });
    return requestContract(
      `${goalArchitecturePath(projectId, goalId, "/metrics/refresh")}?${params.toString()}`,
      browserArchitectureMetricsRefreshStatusBinding,
      signal,
    );
  },

  readArchitectureSourceRevision(signal?: AbortSignal): Promise<BrowserArchitectureSourceRevision> {
    return requestContract(
      "/api/project/architecture/source-revision",
      browserArchitectureSourceRevisionBinding,
      signal,
    );
  },

  /**
   * 启动当前工作区某个范围的指标采集。
   *
   * @remarks
   * 受理成功返回 `running`；同一 Web 服务已有采集时以
   * `metrics_refresh_in_progress` 拒绝，页面应提示而不是启动第二个任务。
   *
   * @param scope - 可采集组件的稳定身份，例如 `packages/runtime`。
   */
  startArchitectureMetricsRefresh(scope: string): Promise<BrowserArchitectureMetricsRefreshStatus> {
    return postContract(
      "/api/project/architecture/metrics/refresh",
      { scope },
      browserArchitectureMetricsRefreshStatusBinding,
    );
  },

  /**
   * 读取某个范围最近的指标采集状态。
   *
   * @param scope - 可采集组件的稳定身份。
   * @param signal - 中止尚未完成的读取。
   */
  readArchitectureMetricsRefresh(
    scope: string,
    signal?: AbortSignal,
  ): Promise<BrowserArchitectureMetricsRefreshStatus> {
    const params = new URLSearchParams({ scope });
    return requestContract(
      `/api/project/architecture/metrics/refresh?${params.toString()}`,
      browserArchitectureMetricsRefreshStatusBinding,
      signal,
    );
  },

  /**
   * 读取两个已扫描源文件之间第一处依赖的只读源码预览。
   *
   * @remarks
   * `kind` 选择要定位的关系；省略时由服务端按源文件语言推断。失败原因是
   * `BrowserApiError.code`：`reference_not_found` 表示引用已消失，
   * `reference_unavailable` 表示路径不在扫描范围或读取失败。
   *
   * @param from - 导入、调用或声明方源文件的仓库相对 POSIX 路径。
   * @param to - 被导入方、命令所在或模块源文件的仓库相对 POSIX 路径。
   * @param signal - 中止尚未完成的读取。
   * @param kind - 要定位的边类型；普通导入省略。
   */
  readArchitectureReference(
    from: string,
    to: string,
    signal?: AbortSignal,
    kind?: BrowserArchitectureDependencyKind,
  ): Promise<BrowserArchitectureReferencePreview> {
    const params = new URLSearchParams({ from, to });
    if (kind !== undefined) params.set("kind", kind);
    return requestContract(
      `/api/project/architecture/reference?${params.toString()}`,
      browserArchitectureReferencePreviewBinding,
      signal,
    );
  },

  /** 订阅覆盖整个 Goal 的安全事件流；Run 切换不关闭订阅。 */
  async *events(
    goalId: string,
    signal: AbortSignal,
  ): AsyncGenerator<BrowserGoalEvent> {
    const response = await fetch(
      apiUrl(`/api/goals/${encodeURIComponent(goalId)}/events`),
      {
        headers: authorizedHeaders({ accept: "text/event-stream" }),
        signal,
      },
    );
    if (!response.ok) throw await responseError(response);
    if (response.body === null) throw new Error("event_stream_missing_body");

    for await (const message of readSseMessages(response.body, signal)) {
      if (message.event !== undefined && message.event !== "update") continue;
      const value = parseSseJson(message.data, "invalid_event_response");
      const result = browserGoalEventBinding.read(value, "strip");
      if (!result.ok) throw new Error("invalid_event_response");
      reportWireDiagnostic(result.diagnostic);
      yield result.data;
    }
  },
};

/** 脱敏的套餐登录状态、账户显示信息与可操作的失败原因。 */
export type ChatGPTPlanState = {
  readonly status: "idle" | "pending" | "connected" | "disconnected" | "failed" | "reconnect_required";
  readonly email?: string;
  readonly error?: string;
};

function isChatGPTPlanState(value: unknown): value is ChatGPTPlanState {
  return isRecord(value) && typeof value.status === "string"
    && ["idle", "pending", "connected", "disconnected", "failed", "reconnect_required"].includes(value.status)
    && (value.email === undefined || typeof value.email === "string")
    && (value.error === undefined || typeof value.error === "string");
}

async function requestProviderModels(
  input: BrowserProviderModelQuery,
  signal?: AbortSignal,
): Promise<BrowserProviderModels> {
  return requestContract(
    "/api/providers/models",
    browserProviderModelsBinding,
    signal,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
}

function parseSseJson(data: string, errorCode: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    throw new Error(errorCode);
  }
}

async function postJson<T>(path: string, body: unknown, guard: (value: unknown) => value is T): Promise<T> {
  return requestJson(path, guard, undefined, {
    method: "POST",
    headers: authorizedHeaders({ "content-type": "application/json" }),
    body: JSON.stringify(body),
  });
}

async function postContract<T>(path: string, body: unknown, binding: ContractBinding<T>, precheck?: (value: unknown) => boolean): Promise<T> {
  return requestContract(path, binding, undefined, {
    method: "POST",
    headers: authorizedHeaders({ "content-type": "application/json" }),
    body: JSON.stringify(body),
  }, precheck);
}

/** 包含响应正文在内的目录读取有时限；切换草稿时沿用调用方取消语义。 */
async function readModelDirectory<T>(path: string, binding: ContractBinding<T>, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 15_000);
  try {
    return await requestContract(path, binding, controller.signal);
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new BrowserApiError("model_catalog_timeout", 0, false);
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

async function requestContract<T>(
  path: string,
  binding: ContractBinding<T>,
  signal?: AbortSignal,
  init: RequestInit = {},
  precheck?: (value: unknown) => boolean,
  postRead?: (data: T) => boolean,
): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: authorizedHeaders(init.headers),
    ...(signal === undefined ? {} : { signal }),
  });
  if (!response.ok) throw await responseError(response);
  const value: unknown = await response.json();
  if (precheck !== undefined && !precheck(value)) throw new Error("invalid_api_response");
  const result = binding.read(value, "strip");
  if (!result.ok) throw new Error("invalid_api_response");
  if (postRead !== undefined && !postRead(result.data)) throw new Error("invalid_api_response");
  reportWireDiagnostic(result.diagnostic);
  return result.data;
}

/**
 * 请求 Desktop 对已提交的 Run 文件执行本机操作。项目、Run 与路径来源由 sidecar 复核。
 * @example
 * ```ts
 * await actOnRunArtifact("project-1", "goal-1", "run-1", "report.md", "reveal");
 * ```
 */
export async function actOnRunArtifact(projectId: string, goalId: string, runId: string, path: string, action: "open" | "reveal"): Promise<void> {
  await requestJson(
    projectApiPath(projectId, `/api/goals/${encodeURIComponent(goalId)}/runs/${encodeURIComponent(runId)}/artifacts/${action}`),
    (value): value is { ok: true } => isRecord(value) && value.ok === true,
    undefined,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }) },
  );
}

/** 通过当前连接发送已授权请求，响应不符合调用方契约时拒绝。 */
export async function requestJson<T>(
  path: string,
  guard: (value: unknown) => value is T,
  signal?: AbortSignal,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: authorizedHeaders(init.headers),
    ...(signal === undefined ? {} : { signal }),
  });
  if (!response.ok) throw await responseError(response);
  const value: unknown = await response.json();
  if (!guard(value)) throw new Error("invalid_api_response");
  return value;
}

function reportWireDiagnostic(diagnostic: ContractDiagnostic | undefined): void {
  if (diagnostic === undefined) return;
  try {
    console.debug("[goal-board] response has unknown fields", diagnostic);
  } catch {
    // 诊断输出失败不改变合法 API 响应的读取结果。
  }
}

function hasNoPlaintextSettingsCredential(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.settings)) return false;
  const connections = value.settings.providers;
  return Array.isArray(connections)
    && connections.every(connection => isRecord(connection) && !("apiKey" in connection));
}

function isSettingsErrorCode(value: unknown): value is BrowserSettingsError {
  return value === "settings_conflict"
    || value === "settings_invalid"
    || value === "settings_path_not_writable"
    || value === "settings_unavailable";
}

/** 读取失败体中的可选诊断；形状不完整时整体丢弃，不作为成功结果使用。 */
function readSettingsDiagnostics(value: unknown): readonly BrowserSettingsDiagnostic[] | undefined {
  if (!Array.isArray(value)) return undefined;
  if (!value.every(item => isRecord(item) && typeof item.path === "string" && typeof item.message === "string")) return undefined;
  return value as readonly BrowserSettingsDiagnostic[];
}

function authorizedHeaders(input?: HeadersInit): Headers {
  const currentToken = readAccessToken();
  if (currentToken.length === 0) throw new Error("browser_session_token_missing");
  const headers = new Headers(input);
  headers.set("authorization", `Bearer ${currentToken}`);
  if (!headers.has("accept")) headers.set("accept", "application/json");
  return headers;
}

async function responseError(response: Response): Promise<BrowserApiError> {
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    value = undefined;
  }
  const body = isRecord(value) ? value : {};
  return new BrowserApiError(
    typeof body.error === "string" ? body.error : "request_failed",
    response.status,
    body.refresh === true,
    typeof body.message === "string" ? body.message : undefined,
    typeof body.directory === "string" ? body.directory : undefined,
    body.error === "architecture_source_too_large" && typeof body.path === "string"
      && !/[\\:\p{Cc}]/u.test(body.path)
      && body.path.split("/").every(segment => segment !== "" && segment !== "." && segment !== "..") ? body.path : undefined,
  );
}
