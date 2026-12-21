import type { ExecutionControl } from "../../execution-control/src/index";
import type { GoalMessage, GoalModelSelection, Observation } from "./domain";
import type { TrajectoryEvent } from "./trajectory";
import { isRecord } from "../../contracts/src/index";

/** 发起提炼的既有 Runtime 边界；不写入模型提炼消息。 */
export type ContextCompactionTrigger = "threshold" | "context_window" | "command";

/**
 * 上下文提炼的输入。
 *
 * @remarks
 * `evictedTranscript` 是将被移出工作窗口的完整历史，`recentTranscript` 是保留的近期
 * 完整交互，只作为判断旧信息是否仍相关的线索。实现不得写入 Working Memory，也不得
 * 改变 Goal 状态。
 *
 * @example
 * ```ts
 * const input: ContextCompactionInput = {
 *     trigger: "threshold",
 *     intent: "修复登录回归",
 *     evictedTranscript: "user: ...\nassistant: ...",
 *     recentTranscript: "user: ...",
 *     evictedCharacters: 1200,
 * };
 * ```
 */
export interface ContextCompactionInput {
    /** 仅供运行宿主判断当前提炼是否属于超窗恢复。 */
    readonly trigger: ContextCompactionTrigger;
    /** Goal 的原始意图，作为接续依据。 */
    readonly intent: string;
    /** 已批准任务的目标；未批准时省略。 */
    readonly objective?: string | undefined;
    /** 当前 Goal 的模型选择；按同一推理档位与输出上限调用提炼模型。 */
    readonly modelSelection?: GoalModelSelection | undefined;
    /** 将被移出工作窗口的历史正文。 */
    readonly evictedTranscript: string;
    /** 当前 Epoch 开启时已提交的累计摘要；是历史来源，不是本轮新消息。 */
    readonly previousSummary?: string;
    /** 保留在工作窗口中的近期完整交互。 */
    readonly recentTranscript: string;
    /** 被移出历史的字符数，用于判断提炼是否确实缩减。 */
    readonly evictedCharacters: number;
}

/**
 * 执行一轮提炼的模型调用端口。
 *
 * @remarks
 * 端口只负责一次模型调用与文本提取；候选选择、有效性判断与提交边界由 Runtime 负责。
 *
 * @example
 * ```ts
 * const port: ContextCompactionPort = { compact: async (input, control) => model(input, control) };
 * ```
 */
export interface ContextCompactionPort {
    /**
     * @param input - 待提炼历史与接续线索。
     * @param control - 当前推进或整理命令共享的中止信号；模型调用应透传该信号。
     * @returns 压缩正文；无法产出有效结果时返回 `undefined`。
     * @throws 中止时传播 `ExecutionAbortedError`，不返回可提交摘要。
     */
    compact(input: ContextCompactionInput, control?: ExecutionControl): Promise<string | undefined>;
}

/**
 * 提炼失败或无需提炼的原因。
 *
 * @example
 * ```ts
 * const result: ContextCompactionResult = { kind: "unchanged", reason: "not_reduced" };
 * ```
 */
export type ContextCompactionSkipReason = "invalid" | "not_reduced" | "failed";

/**
 * 一轮提炼的结论。
 *
 * @example
 * ```ts
 * const result: ContextCompactionResult = { kind: "compacted", body: "已验证：..." };
 * ```
 */
export type ContextCompactionResult =
    | { readonly kind: "compacted"; readonly body: string }
    | { readonly kind: "unchanged"; readonly reason: ContextCompactionSkipReason };

/** 保留在当前窗口中的近期完整交互数。 */
const RETAINED_INTERACTIONS = 2;

/**
 * 把消息投影为可提炼的确定性正文。
 *
 * @param messages - 已提交的对话消息。
 * @returns 逐行 `role: content` 文本；空白内容被跳过。
 * @example
 * ```ts
 * const transcript = renderCompactionTranscript(messages);
 * ```
 */
export function renderCompactionTranscript(messages: readonly GoalMessage[]): string {
    return messages
        .map((message) => {
            const content = message.content.trim();
            return content.length === 0 ? "" : `${message.role}: ${content}`;
        })
        .filter((line) => line.length > 0)
        .join("\n");
}

/**
 * 选择本轮可以被移出窗口的历史，并保留最近若干个完整交互。
 *
 * @param messages - 当前 Goal 的全部已提交消息。
 * @param conversationStartIndex - 当前 Epoch 的窗口起点。
 * @returns 可移出的历史与保留的近期交互；没有足够完整交互可供移出时返回 `undefined`。
 * @example
 * ```ts
 * const window = selectCompactionWindow(goal.state.messages, goal.state.run.contextEpoch.conversationStartIndex);
 * ```
 */
export function selectCompactionWindow(
    messages: readonly GoalMessage[],
    conversationStartIndex: number,
): { readonly evicted: readonly GoalMessage[]; readonly retained: readonly GoalMessage[]; readonly retainedStartIndex: number } | undefined {
    const userIndexes: number[] = [];
    for (let index = conversationStartIndex; index < messages.length; index += 1) {
        if (messages[index]?.role === "user") userIndexes.push(index);
    }
    // 至少需要 RETAINED_INTERACTIONS + 1 个用户交互，才能既移出历史又保留近期完整交互。
    if (userIndexes.length <= RETAINED_INTERACTIONS) return undefined;
    const retainedStartIndex = userIndexes[userIndexes.length - RETAINED_INTERACTIONS]!;
    const evicted = messages.slice(conversationStartIndex, retainedStartIndex);
    if (evicted.length === 0) return undefined;
    return {
        evicted,
        retained: messages.slice(retainedStartIndex),
        retainedStartIndex,
    };
}

/** 提炼输入中的单条观测和全部观测分别限长，避免整理请求再次超窗。 */
const MAX_OBSERVATION_TRANSCRIPT_CHARS = 6_000;
const MAX_OBSERVATIONS_TRANSCRIPT_CHARS = 96_000;

function truncateTranscriptText(text: string): string {
    const trimmed = text.trim();
    if (trimmed.length <= MAX_OBSERVATION_TRANSCRIPT_CHARS) return trimmed;
    const middle = trimmed.slice(2_000, -2_000).split("\n");
    const diagnostics = middle.filter(line => /\b(?:error|failed|failure|exception|traceback|warning|assertionerror)\b|^\s*(?:FAIL|ERR!|✖|×)/iu.test(line))
        .slice(0, 8).join("\n").slice(0, 1_000);
    const half = Math.floor((MAX_OBSERVATION_TRANSCRIPT_CHARS - 1_100) / 2);
    return [
        trimmed.slice(0, half),
        "[output truncated]",
        ...(diagnostics.length === 0 ? [] : [`[diagnostics]\n${diagnostics}`]),
        trimmed.slice(-half),
    ].join("\n");
}

function observationOutputText(output: unknown): string {
    if (typeof output === "string") return output;
    if (isRecord(output) && typeof output.text === "string" && typeof output.path === "string") {
        const { text, ...metadata } = output;
        return `${JSON.stringify(metadata)}\n${text}`;
    }
    if (isRecord(output) && typeof output.stdout === "string") {
        const { stdout, stderr, ...metadata } = output;
        return [
            JSON.stringify(metadata), "stdout:", stdout,
            ...(typeof stderr === "string" && stderr.length > 0 ? ["stderr:", stderr] : []),
        ].join("\n");
    }
    return JSON.stringify(output) ?? "";
}

function summarizeObservation(observation: Observation): string {
    if (observation.kind === "success") {
        const raw = observationOutputText(observation.output);
        if (raw.trim().length === 0) return truncateTranscriptText(observation.summary);
        return truncateTranscriptText(raw);
    }
    if (observation.kind === "failure") {
        return truncateTranscriptText(`failure: ${observation.message}`);
    }
    return truncateTranscriptText(`rejected: ${observation.reason}`);
}

function measureObservationPayloadCharacters(observation: Observation): number {
    if (observation.kind === "success") {
        const serialized = typeof observation.output === "string"
            ? observation.output
            : JSON.stringify(observation.output) ?? "";
        return serialized.length + (observation.summary?.length ?? 0);
    }
    if (observation.kind === "failure") return observation.message.length;
    return observation.reason.length;
}

/**
 * 统计当前 Epoch 内将被切断的已提交工具观测真实字符体积。
 *
 * @remarks
 * 用于判断压缩正文是否确实缩减了工作窗口体积，避免因提炼输入只传精简摘要而低估实际移出量。
 *
 * @param events - 当前 Epoch 可见范围内的已提交轨迹事件。
 * @returns 已提交工具观测的字符总量。
 * @example
 * ```ts
 * const evictedToolChars = measureToolObservationCompactionCharacters(events);
 * ```
 */
export function measureToolObservationCompactionCharacters(
    events: readonly TrajectoryEvent[],
): number {
    let total = 0;
    for (const event of events) {
        if (event.eventType !== "observation_recorded") continue;
        total += measureObservationPayloadCharacters(event.payload.observation);
    }
    return total;
}

/**
 * 将当前 Epoch 内已提交的工具观测事实投影为可提炼正文。
 *
 * @param events - 当前 Epoch 可见范围内的已提交轨迹事件。
 * @returns 带来源的实际观测输出；过长输出保留首尾，超出总预算时优先保留近期观测。
 * @example
 * ```ts
 * const transcript = renderToolObservationCompactionTranscript(events);
 * ```
 */
export function renderToolObservationCompactionTranscript(
    events: readonly TrajectoryEvent[],
): string {
    const lines: string[] = [];
    const started = new Map(events.flatMap(event => event.eventType === "tool_started"
        ? [[`${event.runId}\0${event.payload.actionId}`, event.payload.toolId] as const]
        : []));
    let size = 0;
    for (const event of [...events].reverse()) {
        if (event.eventType !== "observation_recorded") continue;
        const summary = summarizeObservation(event.payload.observation);
        if (summary.length === 0) continue;
        const toolId = started.get(`${event.runId}\0${event.payload.actionId}`);
        const line = `tool_observation(#${event.sequence}): source=event:${event.runId}:${event.sequence}`
            + (toolId === undefined ? "" : ` tool=${toolId}`) + `\n${summary}`;
        if (size + line.length > MAX_OBSERVATIONS_TRANSCRIPT_CHARS) break;
        lines.push(line);
        size += line.length;
    }
    return lines.reverse().join("\n");
}

/**
 * 在对话轮次不足常规滑窗、但当前 Epoch 已有工具观测轨迹时构造提炼窗口。
 *
 * @remarks
 * 至少保留最新一轮完整用户交互；若当前 Epoch 有两轮用户对话，同时将较早一轮对话并入待提炼正文。
 *
 * @param messages - 当前 Goal 的全部已提交消息。
 * @param conversationStartIndex - 当前 Epoch 的对话起点。
 * @param toolTranscript - 当前 Epoch 已提交工具观测的提炼文本。
 * @returns 待提炼正文、保留正文与新起点；无工具观测时返回 `undefined`。
 * @example
 * ```ts
 * const fallback = selectToolTrajectoryCompactionWindow(messages, 0, toolTranscript);
 * ```
 */
export function selectToolTrajectoryCompactionWindow(
    messages: readonly GoalMessage[],
    conversationStartIndex: number,
    toolTranscript: string,
): { readonly evictedTranscript: string; readonly recentTranscript: string; readonly retainedStartIndex: number } | undefined {
    const trimmedTools = toolTranscript.trim();
    if (trimmedTools.length === 0) return undefined;

    const userIndexes: number[] = [];
    for (let index = conversationStartIndex; index < messages.length; index += 1) {
        if (messages[index]?.role === "user") userIndexes.push(index);
    }
    const retainedStartIndex = userIndexes.length >= 2
        ? userIndexes[userIndexes.length - 1]!
        : conversationStartIndex;
    const evictedConversation = renderCompactionTranscript(messages.slice(conversationStartIndex, retainedStartIndex));
    const evictedTranscript = evictedConversation.length === 0
        ? trimmedTools
        : `${evictedConversation}\n${trimmedTools}`;
    const recentTranscript = renderCompactionTranscript(messages.slice(retainedStartIndex));
    return { evictedTranscript, recentTranscript, retainedStartIndex };
}

/**
 * 校验提炼正文是否可用且确实缩减了窗口。
 *
 * @param body - 端口返回的压缩正文。
 * @param evictedCharacters - 被移出历史的字符数。
 * @param sourceReferences - 可用于核对正文中事件引用的已提交来源；省略时仅检查正文长度。
 * @returns 可提交的正文，或不可提交的原因。
 * @example
 * ```ts
 * const result = evaluateCompactionBody("已验证：...", 1200);
 * ```
 */
export function evaluateCompactionBody(
    body: string | undefined,
    evictedCharacters: number,
    sourceReferences?: readonly string[],
): ContextCompactionResult {
    if (body === undefined) return { kind: "unchanged", reason: "failed" };
    const trimmed = body.trim();
    if (trimmed.length === 0) return { kind: "unchanged", reason: "invalid" };
    if (!Number.isSafeInteger(evictedCharacters) || evictedCharacters <= 0) {
        return { kind: "unchanged", reason: "invalid" };
    }
    if (sourceReferences !== undefined) {
        const allowed = new Set(sourceReferences);
        for (const reference of trimmed.matchAll(/\bevent:[A-Za-z0-9_-]+:[1-9][0-9]*\b/gu)) {
            if (!allowed.has(reference[0])) return { kind: "unchanged", reason: "invalid" };
        }
    }
    // 未缩减的正文会让下一窗口比旧窗口更大，必须留在旧 Epoch。
    if (trimmed.length >= evictedCharacters) return { kind: "unchanged", reason: "not_reduced" };
    return { kind: "compacted", body: trimmed };
}
