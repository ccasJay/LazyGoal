import { createHash } from "node:crypto";
import type {
    GoalContextIndexSnapshot,
    GoalStageEntry,
    GoalNoteEntry,
    GoalSourceEnvelope,
} from "./goal-context-index";
import type {
    GoalContextDirectoryEntry,
    GoalContextExpandedSource,
} from "./types";
import { ContextLookupProtocolError, parseContextSourceRef } from "./context-protocol";
import {
    CONTEXT_LOOKUP_MAX_DIRECTORY_ENTRIES,
    CONTEXT_LOOKUP_MAX_SOURCE_CHARS,
    CONTEXT_LOOKUP_MAX_TITLE_CHARS,
} from "./types";

/** 默认单页返回的目录条目上限。 */
export const DEFAULT_DIRECTORY_PAGE_LIMIT = 10;
/** 单页返回的目录条目最大允许上限。 */
export const MAX_DIRECTORY_PAGE_LIMIT = CONTEXT_LOOKUP_MAX_DIRECTORY_ENTRIES;
/** 默认单次来源展开的最大字符数。 */
export const DEFAULT_EXPAND_CHAR_LIMIT = 4096;
/** 单次来源展开的最大允许字符数。 */
export const MAX_EXPAND_CHAR_LIMIT = CONTEXT_LOOKUP_MAX_SOURCE_CHARS;

/**
 * 编码 Goal 上下文目录分页游标。
 *
 * @remarks
 * 游标绑定当前目录内容与查询条件；无关事实追加不改变游标，目录或条件变化则拒绝旧游标。
 *
 * @param sourceDigest - 来源索引的 SHA-256 摘要。
 * @param offset - 当前已读取的条目偏移量。
 * @returns 编码后的游标字符串。
 *
 * @example
 * ```ts
 * const cursor = encodeGoalContextCursor("digest-sha256", 10);
 * ```
 */
export function encodeGoalContextCursor(
    sourceDigest: string,
    offset: number,
): string {
    const safeDigest = Buffer.from(sourceDigest, "utf8").toString("base64url");
    return `cur_${safeDigest}_${offset}`;
}

/**
 * 解码并验证 Goal 上下文目录分页游标。
 *
 * @param cursor - 分页游标字符串。
 * @param expectedSourceDigest - 当前目录查询期望的摘要。
 * @returns 偏移量数字。
 * @throws ContextLookupProtocolError 当游标格式损坏或来源摘要不匹配时。
 *
 * @example
 * ```ts
 * const offset = decodeGoalContextCursor(cursor, currentSnapshot.sourceDigest);
 * ```
 */
export function decodeGoalContextCursor(
    cursor: string,
    expectedSourceDigest: string,
): number {
    const parts = cursor.split("_");
    if (parts.length !== 3 || parts[0] !== "cur") {
        throw new ContextLookupProtocolError("Invalid cursor format");
    }
    const digestB64 = parts[1]!;
    const offsetStr = parts[2]!;
    const offset = /^(?:0|[1-9][0-9]*)$/u.test(offsetStr) ? Number(offsetStr) : NaN;
    if (!Number.isSafeInteger(offset) || offset < 0) {
        throw new ContextLookupProtocolError("Invalid cursor offset");
    }
    const decodedDigest = Buffer.from(digestB64, "base64url").toString("utf8");
    if (decodedDigest !== expectedSourceDigest) {
        throw new ContextLookupProtocolError(
            "Cursor has expired or source digest mismatch",
        );
    }
    return offset;
}

/**
 * 将索引快照中的阶段和重要信息记录转换为统一目录条目列表。
 */
function extractDirectoryEntries(
    index: GoalContextIndexSnapshot,
): GoalContextDirectoryEntry[] {
    const entries: GoalContextDirectoryEntry[] = [];

    // 阶段条目
    for (const stage of index.stages) {
        const summaryText = stage.summary ?? stage.rejectionFeedback;
        entries.push({
            sourceRef: `stage:${stage.runId}:${stage.stageId}`,
            category: "stage",
            runId: stage.runId,
            stageId: stage.stageId,
            title: stage.target,
            status: stage.status,
            ...(summaryText !== undefined ? { summary: summaryText } : {}),
            sourceDescription: `events: ${stage.source.firstSequence}-${stage.source.lastSequence}`,
        });
    }

    // 重要信息记录条目
    const noteIdCounts = new Map<string, number>();
    for (const note of index.notes) {
        noteIdCounts.set(note.noteId, (noteIdCounts.get(note.noteId) ?? 0) + 1);
    }
    for (const note of index.notes) {
        const isDuplicateId = (noteIdCounts.get(note.noteId) ?? 0) > 1;
        entries.push({
            sourceRef: isDuplicateId ? `note:${note.runId}:${note.noteId}` : `note:${note.noteId}`,
            category: note.category,
            runId: note.runId,
            ...(note.stageId !== undefined ? { stageId: note.stageId } : {}),
            title: note.content,
            status: "active",
            ...(note.reason !== undefined ? { summary: note.reason } : {}),
            sourceDescription: note.source.kind,
            ...(note.supersedesNoteId !== undefined ? { supersedesNoteId: note.supersedesNoteId } : {}),
        });
    }

    // 确定性排序：优先按 runId 升序，再按 category，再按 sourceRef
    entries.sort((a, b) => {
        if (a.runId !== b.runId) return a.runId.localeCompare(b.runId);
        if (a.category !== b.category) return a.category.localeCompare(b.category);
        return a.sourceRef.localeCompare(b.sourceRef);
    });

    return entries;
}

function titlePreview(value: string): string {
    if (value.length <= CONTEXT_LOOKUP_MAX_TITLE_CHARS) return value;
    return value.slice(0, CONTEXT_LOOKUP_MAX_TITLE_CHARS - 1).trimEnd() + "…";
}

function directoryPage(
    entries: readonly GoalContextDirectoryEntry[],
    key: readonly string[],
    options: { readonly cursor?: string; readonly limit?: number } | undefined,
) {
    // Lookup 自己也追加事实。游标只绑定可观察的目录与查询，不绑定每一条提交造成的水位变化。
    const digest = createHash("sha256").update(JSON.stringify([key, entries])).digest("hex");
    const offset = options?.cursor === undefined ? 0 : decodeGoalContextCursor(options.cursor, digest);
    const limit = Math.min(Math.max(1, options?.limit ?? DEFAULT_DIRECTORY_PAGE_LIMIT), MAX_DIRECTORY_PAGE_LIMIT);
    const page: GoalContextDirectoryEntry[] = [];
    let bytes = 2;
    for (const entry of entries.slice(offset, offset + limit)) {
        const { summary, ...rest } = entry;
        const projected = {
            ...rest,
            title: titlePreview(entry.title),
            ...(summary === undefined || summary.trim() === "" ? {} : { summary: titlePreview(summary) }),
        };
        bytes += Buffer.byteLength(JSON.stringify(projected), "utf8") + 1;
        // 留出完整外层 DTO、来源水位和分页元数据的预算。
        if (bytes > 12 * 1024) break;
        page.push(projected);
    }
    const next = offset + page.length;
    const hasMore = next < entries.length;
    if (hasMore && page.length === 0) throw new ContextLookupProtocolError("Directory entry exceeds its page budget");
    return {
        entries: Object.freeze(page),
        ...(hasMore ? { nextCursor: encodeGoalContextCursor(digest, next) } : {}),
        hasMore,
    };
}

/**
 * 浏览 Goal 上下文目录。
 *
 * @param index - 已构建的 Goal 索引快照。
 * @param options - 包含游标、数量限制和类别过滤的可选参数。
 * @returns 稳定排序的有界条目列表及下一页游标。
 *
 * @example
 * ```ts
 * const result = executeDirectoryBrowse(index, { limit: 10 });
 * ```
 */
export function executeDirectoryBrowse(
    index: GoalContextIndexSnapshot,
    options?: {
        readonly cursor?: string;
        readonly limit?: number;
        readonly category?: string;
    },
): {
    readonly entries: readonly GoalContextDirectoryEntry[];
    readonly nextCursor?: string;
    readonly hasMore: boolean;
} {
    let all = extractDirectoryEntries(index);
    if (options?.category !== undefined && options.category !== "all") {
        all = all.filter((e) => e.category === options.category);
    }

    return directoryPage(all, [index.goalId, "directory_browse", options?.category ?? "all"], options);
}

/**
 * 在 Goal 上下文目录中执行关键词检索。
 *
 * @param index - 已构建的 Goal 索引快照。
 * @param options - 包含检索词、游标与数量限制的参数。
 * @returns 匹配的目录条目列表与下一页游标。
 *
 * @example
 * ```ts
 * const result = executeDirectorySearch(index, { query: "JWT 鉴权" });
 * ```
 */
export function executeDirectorySearch(
    index: GoalContextIndexSnapshot,
    options: {
        readonly query: string;
        readonly cursor?: string;
        readonly limit?: number;
        readonly category?: string;
    },
): {
    readonly entries: readonly GoalContextDirectoryEntry[];
    readonly nextCursor?: string;
    readonly hasMore: boolean;
} {
    const rawQuery = options.query.trim().toLowerCase();
    if (rawQuery.length === 0) {
        throw new ContextLookupProtocolError("query must be non-empty for directory_search");
    }

    let all = extractDirectoryEntries(index);
    if (options.category !== undefined && options.category !== "all") {
        all = all.filter((e) => e.category === options.category);
    }

    const queryTokens = rawQuery.split(/\s+/).filter(Boolean);
    const matched = all.filter((entry) => {
        const textToSearch = `${entry.title} ${entry.summary ?? ""} ${entry.stageId ?? ""}`.toLowerCase();
        return queryTokens.some((token) => textToSearch.includes(token));
    });

    return directoryPage(matched, [index.goalId, "directory_search", rawQuery, options.category ?? "all"], options);
}

/**
 * 直接展开可验证来源引用的详情内容。
 *
 * @remarks
 * 支持直接展开阶段、重要信息记录、消息和宿主明确提供的已提交观察；不读取通用事件载荷。
 * 不执行任何文件操作或业务工具，非法或越界引用将明确抛出异常。
 *
 * @param index - 已构建的 Goal 索引快照。
 * @param envelope - 包含权威边界与事实的输入信封。
 * @param options - 包含引用标识、偏移量与长度限制的参数。
 * @returns 展开的详情正文、截断标记与总长度。
 *
 * @example
 * ```ts
 * const expanded = executeSourceExpand(index, envelope, { sourceRef: "stage:run-1:stage-1" });
 * ```
 */
export function executeSourceExpand(
    index: GoalContextIndexSnapshot,
    envelope: GoalSourceEnvelope,
    options: {
        readonly sourceRef: string;
        readonly offset?: number;
        readonly limit?: number;
    },
): GoalContextExpandedSource {
    const ref = options.sourceRef.trim();
    const source = parseContextSourceRef(ref);
    const offset = Math.max(0, options.offset ?? 0);
    const limit = Math.min(Math.max(1, options.limit ?? DEFAULT_EXPAND_CHAR_LIMIT), MAX_EXPAND_CHAR_LIMIT);

    const boundaryByRun = new Map<string, number>();
    for (const run of envelope.runs) {
        boundaryByRun.set(run.runId, run.committedThroughSequence);
    }

    if (source.kind === "stage") {
        const { runId, stageId } = source;
        if (!boundaryByRun.has(runId)) {
            throw new ContextLookupProtocolError("Run ID not in source boundaries");
        }

        const stage = index.stages.find(
            (s) => s.runId === runId && s.stageId === stageId,
        );
        if (stage === undefined) {
            throw new ContextLookupProtocolError("Stage not found");
        }

        const fullContent = [
            `Stage ID: ${stage.stageId} (Run: ${stage.runId}, Revision: ${stage.revision})`,
            `Target: ${stage.target}`,
            `Status: ${stage.status}`,
            `Acceptance Criteria:`,
            ...stage.acceptanceCriteria.map((c) => `  - ${c}`),
            ...(stage.summary ? [`Summary: ${stage.summary}`] : []),
            ...(stage.rejectionFeedback ? [`Rejection Feedback: ${stage.rejectionFeedback}`] : []),
            ...(stage.reason ? [`Revision Reason: ${stage.reason}`] : []),
            `Source Sequences: ${stage.source.firstSequence} - ${stage.source.lastSequence}`,
        ].join("\n");

        return {
            sourceRef: ref,
            kind: "stage",
            runId: stage.runId,
            title: titlePreview(stage.target),
            status: stage.status,
            ...sourcePage(fullContent, offset, limit),
            metadata: {
                stageId: stage.stageId,
                revision: stage.revision,
                firstSequence: stage.source.firstSequence,
                lastSequence: stage.source.lastSequence,
            },
        };
    }

    if (source.kind === "note") {
        const notes = index.notes.filter(note => note.noteId === source.noteId
            && (source.runId === undefined || note.runId === source.runId));
        const note = notes.length === 1 ? notes[0] : undefined;
        if (note === undefined || !boundaryByRun.has(note.runId)) {
            throw new ContextLookupProtocolError("Note not found or its reference is ambiguous");
        }

        const fullContent = [
            `Note ID: ${note.noteId} (Category: ${note.category}, Revision: ${note.revision})`,
            `Content: ${note.content}`,
            ...(note.reason ? [`Reason: ${note.reason}`] : []),
            ...(note.stageId ? [`Stage: ${note.stageId}`] : []),
            `Source Kind: ${note.source.kind}`,
            ...(note.supersedesNoteId ? [`Supersedes: ${note.supersedesNoteId}`] : []),
        ].join("\n");

        return {
            sourceRef: ref,
            kind: "note",
            runId: note.runId,
            title: titlePreview(note.content),
            status: "active",
            ...sourcePage(fullContent, offset, limit),
            metadata: {
                noteId: note.noteId,
                category: note.category,
                revision: note.revision,
            },
        };
    }

    if (source.kind === "event") {
        const { runId, sequence } = source;
        const boundary = boundaryByRun.get(runId);
        if (boundary === undefined || sequence > boundary) {
            throw new ContextLookupProtocolError("Sequence out of committed boundary");
        }

        const events = envelope.eventsByRun.get(runId) ?? [];
        const event = events.find(item => item.sequence === sequence && item.goalId === envelope.goalId
            && item.runId === runId && item.programId === undefined);
        const fullContent = envelope.readObservation?.(runId, sequence);
        if (event === undefined || (event.eventType !== "tool_finished" && event.eventType !== "observation_recorded")
            || fullContent === undefined) {
            throw new ContextLookupProtocolError("No recoverable observation at this reference");
        }

        return {
            sourceRef: ref,
            kind: "event",
            runId,
            title: `Event ${event.sequence} (${event.eventType})`,
            status: "committed",
            ...sourcePage(fullContent, offset, limit),
            metadata: {
                eventType: event.eventType,
                sequence: event.sequence,
                eventId: event.eventId,
            },
        };
    }

    const msg = envelope.messages.find((entry) => entry.messageIndex === source.messageIndex);
    if (msg === undefined) throw new ContextLookupProtocolError("Message not found");
    const fullContent = msg.content ?? `Message [${msg.messageIndex}] (${msg.role}): Content Hash ${msg.contentHash}`;
    return {
        sourceRef: ref,
        kind: "message",
        title: `Message ${msg.messageIndex} (${msg.role})`,
        status: "committed",
        ...sourcePage(fullContent, offset, limit),
        metadata: {
            messageIndex: msg.messageIndex,
            role: msg.role,
            contentHash: msg.contentHash,
        },
    };
}

function sourcePage(fullContent: string, offset: number, limit: number) {
    const start = Math.min(offset, fullContent.length);
    let end = Math.min(fullContent.length, start + limit);
    const pageBudgetBytes = 16 * 1024;
    if (Buffer.byteLength(JSON.stringify(fullContent.slice(start, end)), "utf8") > pageBudgetBytes) {
        // 单页按 UTF-16 定位，但 JSON 转义和多字节文本同时受实际字节预算。
        let low = start + 1;
        let high = end;
        while (low < high) {
            const midpoint = Math.ceil((low + high) / 2);
            if (Buffer.byteLength(JSON.stringify(fullContent.slice(start, midpoint)), "utf8") <= pageBudgetBytes) {
                low = midpoint;
            } else {
                high = midpoint - 1;
            }
        }
        end = low;
    }
    const truncated = end < fullContent.length;
    return {
        content: fullContent.slice(start, end),
        truncated,
        ...(truncated ? { nextOffset: end } : {}),
        totalLength: fullContent.length,
    };
}
