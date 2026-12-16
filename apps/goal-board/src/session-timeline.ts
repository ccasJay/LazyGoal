import type {
  BrowserActivityItem,
  BrowserActivityPage,
  BrowserActivityPosition,
  BrowserGoalSessionState,
  BrowserRunStatus,
} from "../../../packages/web-contracts/src/index";
import { activityCoversMessage, EMPTY_SESSION_OUTPUT_DISPLAY, type SessionOutputDisplay } from "./session-output-consumer";
import type { ActivityGroup } from "./activity-projector";
import type { LiveTextBlock } from "./live-timeline";

/**
 * 单一时间线中的已保存来源边界、消息、事实和当前临时正文。
 *
 * @remarks
 * 各持久化项使用 Activity `itemId` 与位置；Run 终态只由 Goal/Run 状态构造，临时正文身份
 * 仅在当前 Run 内有效，不能作为已保存消息提交或恢复。同一 Action 的授权、执行、重试与
 * 结果事实先归入同一活动，工具活动以真实动作组呈现，组的位置取其首个成员，组内成员保持
 * 各自来源身份。历史检索事实按同 Run 的 `lookupId` 归入单条活动；未命中和失败保持不同状态，
 * 缺失的分页侧不从相邻事实推断。
 * 事实保留真实 executionUnitId，供公开进度关联；缺少身份时不按相邻位置推断。
 * 当前失败 Run 的错误摘要只取同 Run 的窄状态，不附到历史 Run 或尚未结算的 Run。
 *
 * @example
 * ```ts
 * const item: SessionTimelineEntry = {
 *   kind: "message", itemId: "message:m1", presentationKey: "message:m1", runId: "run-1", role: "assistant",
 *   purpose: "answer", content: "完成", position,
 * };
 * ```
 */
export type SessionTimelineEntry =
  | {
      readonly kind: "run";
      readonly itemId: string;
      readonly runId: string;
      readonly status: BrowserRunStatus;
      readonly detail?: BrowserGoalSessionState["currentRunTerminalDetail"];
      readonly position: BrowserActivityPosition;
      readonly queuedStart?: true;
      readonly artifactPaths?: readonly string[];
      readonly netChanges?: BrowserActivityPage["runs"][number]["netChanges"] & { readonly through: number };
    }
  | { readonly kind: "message"; readonly architectureReferences?: ActivityMessageItem["architectureReferences"]; readonly architectureProposals?: ActivityMessageItem["architectureProposals"]; readonly itemId: string; readonly presentationKey: string; readonly runId: string; readonly role: "user" | "assistant"; readonly purpose?: "process" | "answer" | "notice"; readonly sourceKey?: string; readonly stageId?: string; readonly content: string; readonly truncated?: boolean; readonly position: BrowserActivityPosition }
  | { readonly kind: "activity"; readonly itemId: string; readonly runId: string; readonly group: ActivityGroup; readonly position?: BrowserActivityPosition; readonly liveOrder?: number }
  | {
      readonly kind: "lookup";
      readonly itemId: string;
      readonly runId: string;
      readonly lookupId: string;
      readonly status: "requested" | "completed" | "not_found" | "failed";
      readonly request?: string;
      readonly requestDetail?: string;
      readonly resultDetail?: string;
      readonly errorCode?: string;
      readonly executionUnitId?: string;
      readonly stageId?: string;
      readonly position: BrowserActivityPosition;
    }
  | { readonly kind: "interaction"; readonly itemId: string; readonly runId: string; readonly interactionId: string; readonly interactionKind: string; readonly position: BrowserActivityPosition }
  | { readonly kind: "fact"; readonly itemId: string; readonly runId: string; readonly title: string; readonly detail?: string; readonly eventType: string; readonly executionUnitId?: string; readonly stageId?: string; readonly stageRevision?: number; readonly stageTarget?: string; readonly position: BrowserActivityPosition }
  | { readonly kind: "terminal"; readonly itemId: string; readonly runId: string; readonly status: "completed" | "failed" | "cancelled"; readonly detail?: BrowserGoalSessionState["currentRunTerminalDetail"]; readonly position: BrowserActivityPosition }
  | { readonly kind: "live-preview"; readonly itemId: string; readonly runId: string; readonly sourceKey: string; readonly content: string; readonly liveOrder: number; readonly firstObservedOffset?: number; readonly active: boolean; readonly truncated?: boolean; readonly channel?: "text" | "reasoning"; readonly executionUnitId?: string };

/**
 * Activity 时间线的只读投影。
 *
 * @remarks
 * `items` 依据服务端位置排序；阶段与 Action 上下文透传本页来源完整性，阶段声明可在页外。
 * 正文历史保持有界。
 *
 * @example
 * ```ts
 * const entryIds = projection.items.map((item) => item.itemId);
 * ```
 */
export interface SessionTimelineProjection {
  /** 按服务端 Activity 位置排列的本页正文、事实与 Run 边界。 */
  readonly items: readonly SessionTimelineEntry[];
  /** 服务端按 Run 提供的阶段标题、状态与本页完整性；不要求声明位于本页。 */
  readonly stages: BrowserActivityPage["stages"];
  /** 服务端按 Run 和 Action 提供的来源完整性；不扩充已加载成员。 */
  readonly actionGroups: BrowserActivityPage["actionGroups"];
}

/**
 * 从固定 Activity 页和窄 Goal 状态构建单一、稳定的会话时间线。
 *
 * @remarks
 * 已保存项只按服务端位置排序并按稳定身份去重；推送到达的正式消息排在已保存来源之后。
 * 结果不读取临时正文，因此同来源的逐帧正文增长不会重新计算历史投影。Run 完成状态只来自
 * 状态投影，不从模型正文、过程提交或阶段事实推断。同一 Action 的授权、执行、重试与结果
 * 事实先归入一个活动，组出现在其首个成员的位置；实时活动组没有已提交位置，排在当前 Run
 * 末尾。检索请求和结果按 `lookupId` 关联，取当前窗口内最早来源位置；跨页只显示已加载的
 * 事实，不将未命中误判为失败。
 *
 * @param page - 服务端固定水位 Activity 页。
 * @param state - 不含历史正文的当前 Goal 状态。
 * @param activityGroups - 按 Run 收集的真实活动组。
 * @param outputDisplay - 临时正文与已推送正式消息。
 * @returns 按 Run 与来源位置排序的时间线。
 * @example
 * ```ts
 * const timeline = projectSessionTimeline(activityPage, goalState, groups, outputDisplay);
 * ```
 */
export function projectSessionTimeline(
  page: BrowserActivityPage,
  state: BrowserGoalSessionState,
  activityGroups: ReadonlyMap<string, readonly ActivityGroup[]>,
  outputDisplay: SessionOutputDisplay = EMPTY_SESSION_OUTPUT_DISPLAY,
): SessionTimelineProjection {
  const unique = dedupeActivityItems(page.items);
  const byRun = groupActivityItemsByRun(unique);
  const items: SessionTimelineEntry[] = [];
  for (const run of page.runs) {
    items.push(...projectRunEntries(run, byRun.get(run.runId) ?? [], activityGroups, state));
  }
  const interaction = projectInteractionEntry(state, page);
  if (interaction !== undefined) items.push(interaction);
  const savedMessages = new Map(unique.flatMap((item) => item.type === "message" ? [[item.messageId, item] as const] : []));
  const messagesWithPush = mergePushedMessages(items, outputDisplay, savedMessages, page);
  messagesWithPush.sort(compareTimelineEntries);
  return { items: messagesWithPush, stages: page.stages, actionGroups: page.actionGroups };
}

type ActivityItem = BrowserActivityItem;
type ActivityMessageItem = Extract<ActivityItem, { readonly type: "message" }>;
type ActivityFactItem = Extract<ActivityItem, { readonly type: "fact" }>;
type ActivityThinkItem = Extract<ActivityItem, { readonly type: "think" }>;
type ActivityEntry = Extract<SessionTimelineEntry, { readonly kind: "activity" }>;

interface RunProjectionContext {
  readonly groupsBySourceItem: ReadonlyMap<string, ActivityGroup>;
  readonly emittedGroups: Set<string>;
  readonly lookupFacts: ReadonlyMap<string, readonly ActivityFactItem[]>;
  readonly emittedLookups: Set<string>;
}

function dedupeActivityItems(items: readonly ActivityItem[]): ActivityItem[] {
  const unique = new Map<string, ActivityItem>();
  for (const item of items) unique.set(item.itemId, item);
  return [...unique.values()];
}

function groupActivityItemsByRun(items: readonly ActivityItem[]): Map<string, ActivityItem[]> {
  const byRun = new Map<string, ActivityItem[]>();
  for (const item of items) {
    const runItems = byRun.get(item.runId) ?? [];
    runItems.push(item);
    byRun.set(item.runId, runItems);
  }
  return byRun;
}

function projectRunEntries(
  run: BrowserActivityPage["runs"][number],
  unsorted: readonly ActivityItem[],
  activityGroups: ReadonlyMap<string, readonly ActivityGroup[]>,
  state: BrowserGoalSessionState,
): SessionTimelineEntry[] {
  const runItems = [...unsorted].sort((left, right) => comparePositions(left.position, right.position));
  const groups = activityGroups.get(run.runId) ?? [];
  const context = createRunContext(runItems, groups);
  const entries: SessionTimelineEntry[] = [runEntry(run, runItems)];
  for (const item of runItems) {
    if (item.type === "message" && item.questionnaireId !== undefined && state.interaction?.kind === "question"
      && state.interaction.runId === item.runId && state.interaction.interactionId === item.questionnaireId) continue;
    const entry = projectRunItem(item, run.runId, context);
    if (entry !== undefined) entries.push(entry);
  }
  appendLiveGroups(entries, groups, context, run.runId);
  if (run.status === "failed" || run.status === "cancelled") entries.push(terminalEntry(run, runItems, state));
  return entries;
}

function appendLiveGroups(
  entries: SessionTimelineEntry[],
  groups: readonly ActivityGroup[],
  context: RunProjectionContext,
  runId: string,
): void {
  for (const group of groups) {
    if (group.live !== true || context.emittedGroups.has(group.id)) continue;
    context.emittedGroups.add(group.id);
    entries.push(liveGroupEntry(group, runId));
  }
}

function createRunContext(
  runItems: readonly ActivityItem[],
  groups: readonly ActivityGroup[],
): RunProjectionContext {
  const groupsBySourceItem = new Map<string, ActivityGroup>();
  for (const group of groups) {
    const first = group.members[0];
    if (first === undefined) continue;
    if (groupsBySourceItem.has(first.sourceItemId)) continue;
    groupsBySourceItem.set(first.sourceItemId, group);
  }
  const lookupFacts = new Map<string, ActivityFactItem[]>();
  for (const item of runItems) {
    if (item.type !== "fact" || item.lookupId === undefined) continue;
    const events = lookupFacts.get(item.lookupId) ?? [];
    events.push(item);
    lookupFacts.set(item.lookupId, events);
  }
  return {
    groupsBySourceItem,
    emittedGroups: new Set<string>(),
    lookupFacts,
    emittedLookups: new Set<string>(),
  };
}

function projectRunItem(item: ActivityItem, runId: string, context: RunProjectionContext): SessionTimelineEntry | undefined {
  if (item.type === "message") return projectMessageEntry(item);
  if (item.type === "think") return projectThinkEntry(item, context);
  if (item.lookupId !== undefined) return projectLookupEntry(item, runId, context);
  if (item.tool !== undefined) return projectToolEntry(item, runId, context);
  return projectFactEntry(item);
}

function projectMessageEntry(item: ActivityMessageItem): SessionTimelineEntry {
  return {
    kind: "message",
    itemId: item.itemId,
    presentationKey: item.role === "assistant" && item.sourceKey !== undefined ? textPresentationKey({ runId: item.runId, sourceKey: item.sourceKey }) : item.itemId,
    runId: item.runId,
    role: item.role,
    ...(item.purpose === undefined ? {} : { purpose: item.purpose }),
    ...(item.sourceKey === undefined ? {} : { sourceKey: item.sourceKey }),
    ...(item.stageId === undefined ? {} : { stageId: item.stageId }),
    content: item.content,
    ...(item.architectureReferences === undefined ? {} : { architectureReferences: item.architectureReferences }),
    ...(item.architectureProposals === undefined ? {} : { architectureProposals: item.architectureProposals }),
    ...(item.truncated ? { truncated: true } : {}),
    position: item.position,
  };
}

function activityEntry(group: ActivityGroup, runId: string): ActivityEntry {
  return {
    kind: "activity",
    itemId: `activity:${group.id}`,
    runId,
    group,
    ...(group.position === undefined ? {} : { position: group.position }),
  };
}

function liveGroupEntry(group: ActivityGroup, runId: string): ActivityEntry {
  return {
    ...activityEntry(group, runId),
    ...(group.liveOrder === undefined ? {} : { liveOrder: group.liveOrder }),
  };
}

function firstMemberGroup(itemId: string, context: RunProjectionContext): ActivityGroup | undefined {
  const group = context.groupsBySourceItem.get(itemId);
  if (group === undefined || context.emittedGroups.has(group.id)) return undefined;
  context.emittedGroups.add(group.id);
  return group;
}

function projectThinkEntry(item: ActivityThinkItem, context: RunProjectionContext): SessionTimelineEntry | undefined {
  const group = firstMemberGroup(item.itemId, context);
  return group === undefined ? undefined : activityEntry(group, item.runId);
}

function projectToolEntry(item: ActivityFactItem, runId: string, context: RunProjectionContext): SessionTimelineEntry | undefined {
  const group = firstMemberGroup(item.itemId, context);
  return group === undefined ? undefined : activityEntry(group, runId);
}

function lookupStatus(result: ActivityFactItem | undefined): "requested" | "completed" | "not_found" | "failed" {
  if (result?.eventType === "context_lookup_failed") return "failed";
  if (result?.eventType === "context_lookup_not_found") return "not_found";
  if (result?.eventType === "context_lookup_completed") return "completed";
  return "requested";
}

function projectLookupEntry(item: ActivityFactItem, runId: string, context: RunProjectionContext): SessionTimelineEntry | undefined {
  const lookupId = item.lookupId;
  if (lookupId === undefined || context.emittedLookups.has(lookupId)) return undefined;
  context.emittedLookups.add(lookupId);
  const events = context.lookupFacts.get(lookupId) ?? [];
  const request = events.find((event) => event.eventType === "context_lookup_requested");
  const result = events.find((event) => event.eventType !== "context_lookup_requested");
  const first = events.reduce((earliest, event) =>
    comparePositions(event.position, earliest.position) < 0 ? event : earliest, item);
  return {
    kind: "lookup",
    itemId: `lookup:${runId}:${lookupId}`,
    runId,
    lookupId,
    status: lookupStatus(result),
    position: first.position,
    ...lookupRequestFields(request),
    ...lookupResultFields(result, first),
  };
}

type LookupEntry = Extract<SessionTimelineEntry, { readonly kind: "lookup" }>;

function lookupRequestFields(
  request: ActivityFactItem | undefined,
): Pick<LookupEntry, "request" | "requestDetail"> {
  return {
    ...(request?.lookupRequest === undefined ? {} : { request: request.lookupRequest }),
    ...(request?.detail === undefined ? {} : { requestDetail: request.detail }),
  };
}

function lookupResultFields(
  result: ActivityFactItem | undefined,
  first: ActivityFactItem,
): Pick<LookupEntry, "resultDetail" | "errorCode" | "executionUnitId" | "stageId"> {
  return {
    ...(result?.detail === undefined ? {} : { resultDetail: result.detail }),
    ...(result?.lookupErrorCode === undefined ? {} : { errorCode: result.lookupErrorCode }),
    ...(first.executionUnitId === undefined ? {} : { executionUnitId: first.executionUnitId }),
    ...(first.stageId === undefined ? {} : { stageId: first.stageId }),
  };
}

function projectFactEntry(item: ActivityFactItem): SessionTimelineEntry {
  return {
    kind: "fact",
    itemId: item.itemId,
    runId: item.runId,
    title: item.title,
    ...(item.detail === undefined ? {} : { detail: item.detail }),
    eventType: item.eventType,
    ...(item.executionUnitId === undefined ? {} : { executionUnitId: item.executionUnitId }),
    ...(item.stageId === undefined ? {} : { stageId: item.stageId }),
    ...(item.stageRevision === undefined ? {} : { stageRevision: item.stageRevision }),
    ...(item.stageTarget === undefined ? {} : { stageTarget: item.stageTarget }),
    position: item.position,
  };
}

function defaultRunPosition(run: BrowserActivityPage["runs"][number]): BrowserActivityPosition {
  return { runId: run.runId, runOrder: run.runOrder, sequence: 0, itemKind: "fact", order: 0 };
}

function runEntry(run: BrowserActivityPage["runs"][number], runItems: readonly ActivityItem[]): SessionTimelineEntry {
  return {
    kind: "run",
    itemId: `run:${run.runId}`,
    runId: run.runId,
    status: run.status,
    position: runItems[0]?.position ?? defaultRunPosition(run),
    ...(run.terminalDetail === undefined ? {} : { detail: run.terminalDetail }),
    ...(run.queuedStart === undefined ? {} : { queuedStart: run.queuedStart }),
    ...(run.artifactPaths === undefined ? {} : { artifactPaths: run.artifactPaths }),
    ...(run.netChanges === undefined ? {} : { netChanges: { ...run.netChanges, through: run.committedThroughSequence } }),
  };
}

function terminalDetail(
  run: BrowserActivityPage["runs"][number],
  state: BrowserGoalSessionState,
): { readonly detail?: BrowserGoalSessionState["currentRunTerminalDetail"] } {
  if (run.terminalDetail !== undefined) return { detail: run.terminalDetail };
  if (run.status !== "failed"
    || state.runStatus !== "failed"
    || run.runId !== state.currentRunId
    || state.currentRunTerminalDetail === undefined) return {};
  return { detail: state.currentRunTerminalDetail };
}

function terminalEntry(
  run: BrowserActivityPage["runs"][number],
  runItems: readonly ActivityItem[],
  state: BrowserGoalSessionState,
): SessionTimelineEntry {
  return {
    kind: "terminal",
    itemId: `terminal:${run.runId}:${run.status}`,
    runId: run.runId,
    status: run.status as "failed" | "cancelled",
    ...terminalDetail(run, state),
    position: runItems.at(-1)?.position ?? runItems[0]?.position ?? defaultRunPosition(run),
  };
}

function projectInteractionEntry(state: BrowserGoalSessionState, page: BrowserActivityPage): SessionTimelineEntry | undefined {
  const interaction = state.interaction;
  if (interaction === undefined) return undefined;
  const run = page.runs.find((candidate) => candidate.runId === interaction.runId);
  if (run === undefined) return undefined;
  return {
    kind: "interaction",
    itemId: `interaction:${interaction.interactionId}`,
    runId: interaction.runId,
    interactionId: interaction.interactionId,
    interactionKind: interaction.kind,
    position: {
      runId: run.runId,
      runOrder: run.runOrder,
      sequence: run.committedThroughSequence,
      itemKind: "fact",
      order: 0,
    },
  };
}

function mergePushedMessages(
  items: SessionTimelineEntry[],
  outputDisplay: SessionOutputDisplay,
  savedMessages: ReadonlyMap<string, ActivityMessageItem>,
  page: BrowserActivityPage,
): SessionTimelineEntry[] {
  const replacements = new Map<string, SessionTimelineEntry>();
  for (const message of outputDisplay.committedMessages) {
    if (message.goalId !== page.goalId) continue;
    const saved = savedMessages.get(message.messageId);
    if (activityCoversMessage(saved, message)) continue;
    const run = page.runs.find((candidate) => candidate.runId === message.runId);
    if (run === undefined) continue;
    const itemId = saved?.itemId ?? `message:${message.messageId}`;
    const entry: SessionTimelineEntry = {
      kind: "message",
      itemId,
      presentationKey: message.sourceKey === undefined ? itemId : textPresentationKey({ runId: message.runId, sourceKey: message.sourceKey }),
      runId: message.runId,
      role: "assistant",
      ...(message.purpose === undefined ? {} : { purpose: message.purpose }),
      ...(message.sourceKey === undefined ? {} : { sourceKey: message.sourceKey }),
      ...(message.purpose === "process" && saved?.stageId !== undefined ? { stageId: saved.stageId } : {}),
      content: message.content,
      ...(message.truncated ? { truncated: true } : {}),
      position: saved?.position ?? {
        runId: message.runId,
        runOrder: run.runOrder,
        sequence: message.position.afterSequence,
        itemKind: "message",
        order: message.position.order,
      },
    };
    if (saved === undefined) items.push(entry);
    else replacements.set(itemId, entry);
  }
  return replacements.size === 0 ? items : items.map((entry) => replacements.get(entry.itemId) ?? entry);
}

/**
 * 同 Run 的已保存消息与未提交正文共享展示身份；不使用正文判断身份。
 *
 * @param entry - 带 Runtime 来源的正文。
 * @returns Run 内稳定正文定位键。
 */
export function textPresentationKey(entry: { readonly runId: string; readonly sourceKey: string }): string {
  return "text:" + entry.runId + ":" + entry.sourceKey;
}

type TimelineLiveText = Extract<SessionTimelineEntry, { kind: "live-preview" }>;

/**
 * 把实时正文附到同 Run、同来源的已保存位置；只有尚无已保存位置的正文继续参与实时排序。
 *
 * @param entries - Activity 页与已提交推送组成的时间线。
 * @param liveEntries - 当前 Run 的实时条目；公开思考不参与同源正文交接。
 * @returns 以消息身份索引的实时正文，以及未被已保存项接管位置的实时条目。
 */
export function attachLiveTextToMessages(
  entries: readonly SessionTimelineEntry[],
  liveEntries: readonly SessionTimelineEntry[],
): { byMessageId: ReadonlyMap<string, TimelineLiveText>; tail: readonly SessionTimelineEntry[] } {
  const bySource = new Map(liveEntries.flatMap((entry) =>
    entry.kind === "live-preview" && entry.channel !== "reasoning" ? [[textPresentationKey(entry), entry] as const] : []));
  const byMessageId = new Map<string, TimelineLiveText>();
  for (const entry of entries) {
    if (entry.kind !== "message" || entry.role !== "assistant" || entry.sourceKey === undefined) continue;
    const key = textPresentationKey({ runId: entry.runId, sourceKey: entry.sourceKey });
    const live = bySource.get(key);
    if (live === undefined) continue;
    byMessageId.set(entry.itemId, live);
    bySource.delete(key);
  }
  return { byMessageId,
    tail: liveEntries.filter((entry) =>
      entry.kind !== "live-preview" || entry.channel === "reasoning" || bySource.has(textPresentationKey(entry))),
  };
}

/**
 * 把当前连接的临时正文块转换为与活动节点同序的时间线条目。
 *
 * @remarks
 * 条目身份只由 Runtime 来源键决定，正文增长只替换 `content`；只有当前 Run 且处于
 * 运行、等待或已完成时显示，空正文不产生条目。终态的未提交正文不冒充正式答复。
 *
 * @param livePreviews - 当前连接已接纳的临时正文块。
 * @param currentRunId - 窄状态中的当前 Run 身份。
 * @param runStatus - 当前 Run 生命周期状态。
 * @param currentRunPresent - Activity 页是否包含该 Run 的当前记录。
 * @returns 按来源键去重的临时正文条目。
 * @example
 * ```ts
 * const entries = livePreviewEntries(livePreviews, "run-1", "running", true);
 * ```
 */
export function livePreviewEntries(
  livePreviews: readonly LiveTextBlock[],
  currentRunId: string,
  runStatus: BrowserRunStatus,
  currentRunPresent = true,
): readonly SessionTimelineEntry[] {
  if (!currentRunPresent || (runStatus !== "completed" && runStatus !== "running" && runStatus !== "waiting")) return [];
  return livePreviews
    .filter((block) => block.runId === currentRunId
      && block.content.length > 0
      && (runStatus !== "completed" || block.channel !== "reasoning"))
    .map((block) => ({
      kind: "live-preview" as const,
      itemId: `live:${block.sourceKey}`,
      runId: block.runId,
      sourceKey: block.sourceKey,
      content: block.content,
      liveOrder: block.order,
      ...(block.firstObservedOffset === undefined ? {} : { firstObservedOffset: block.firstObservedOffset }),
      active: runStatus === "running" && block.active,
      ...(block.truncated ? { truncated: true } : {}),
      ...(block.channel === undefined ? {} : { channel: block.channel }),
      ...(block.executionUnitId === undefined ? {} : { executionUnitId: block.executionUnitId }),
    }));
}

function compareTimelineEntries(left: SessionTimelineEntry, right: SessionTimelineEntry): number {
  const leftPosition = "position" in left ? left.position : undefined;
  const rightPosition = "position" in right ? right.position : undefined;
  const byPosition = compareOptionalPositions(leftPosition, rightPosition);
  if (byPosition !== 0) return byPosition;
  const byKind = kindRank(left) - kindRank(right);
  if (byKind !== 0) return byKind;
  return left.itemId < right.itemId ? -1 : left.itemId > right.itemId ? 1 : 0;
}

function compareOptionalPositions(
  left: BrowserActivityPosition | undefined,
  right: BrowserActivityPosition | undefined,
): number {
  if (left !== undefined && right !== undefined) return comparePositions(left, right);
  if (left === undefined) return right === undefined ? 0 : 1;
  return -1;
}

function kindRank(entry: SessionTimelineEntry): number {
  if (entry.kind === "run") return 0;
  if (entry.kind === "terminal" || entry.kind === "interaction") return 2;
  if (entry.kind === "activity") return entry.position === undefined ? 3 : 1;
  if (entry.kind === "message" || entry.kind === "fact" || entry.kind === "lookup") return 1;
  return 4;
}

function comparePositions(left: BrowserActivityPosition, right: BrowserActivityPosition): number {
  return left.runOrder - right.runOrder
    || left.sequence - right.sequence
    || (left.itemKind === right.itemKind ? 0 : left.itemKind === "fact" ? -1 : 1)
    || left.order - right.order;
}
