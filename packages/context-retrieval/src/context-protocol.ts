import { createHash } from "node:crypto";

import {
    canonicalJson,
    compareCodeUnits,
    isRecord,
} from "../../contracts/src/index";
import type {
    ContextLookupFilters,
    ContextLookupNeed,
    ContextLookupRequest,
} from "../../model-contracts/src/index";
import type {
    ContextLookupMatch,
    ContextLookupMatchedField,
    ContextLookupResult,
    ContextLookupRunBoundary,
    GoalContextDirectoryEntry,
    GoalContextExpandedSource,
} from "./types";
import {
    CONTEXT_LOOKUP_DEFAULT_INDEX_VERSION,
    CONTEXT_LOOKUP_MAX_MATCHES,
    CONTEXT_LOOKUP_MAX_DIRECTORY_ENTRIES,
    CONTEXT_LOOKUP_MAX_SOURCE_CHARS,
    CONTEXT_LOOKUP_MAX_TITLE_CHARS,
    CONTEXT_LOOKUP_MAX_REF_CHARS,
    CONTEXT_LOOKUP_MAX_REASON_LENGTH,
    CONTEXT_LOOKUP_MAX_ERROR_CODE_LENGTH,
    CONTEXT_LOOKUP_MAX_ERROR_MESSAGE_LENGTH,
    CONTEXT_LOOKUP_MAX_PREVIEW_LENGTH,
    CONTEXT_LOOKUP_MAX_RESULT_BYTES,
    CONTEXT_LOOKUP_RESULT_VERSION,
    CONTEXT_LOOKUP_MATCHED_FIELDS,
} from "./types";
import { roundScore } from "./score-rounding";

/** Context Lookup 输入协议错误码。 */
export const CONTEXT_LOOKUP_PROTOCOL_ERROR_CODE = "INVALID_CONTEXT_LOOKUP" as const;

/** Context Lookup 请求的固定资源上限。 */
export const CONTEXT_LOOKUP_MAX_QUESTION_LENGTH = 1024;
export const CONTEXT_LOOKUP_MAX_FILTER_ITEMS = 16;

/** Context Lookup 请求违反结构或资源限制时抛出的错误。 */
export class ContextLookupProtocolError extends Error {
    readonly code = CONTEXT_LOOKUP_PROTOCOL_ERROR_CODE;

    constructor(message: string) {
        super(`${CONTEXT_LOOKUP_PROTOCOL_ERROR_CODE}: ${message}`);
        this.name = "ContextLookupProtocolError";
    }
}

/** 判断未知值是否为最小 Context Lookup 请求对象。 */
export function isContextLookupRequest(
    value: unknown,
): value is ContextLookupRequest {
    try {
        normalizeContextLookupRequest(value);
        return true;
    } catch {
        return false;
    }
}

/**
 * 校验并规范化 Context Lookup 请求。
 *
 * @param value - Agent 或外部边界返回的未知值。
 * @returns 按操作分支校验并规范化、且不与输入共享引用的请求。
 * @throws ContextLookupProtocolError 当操作、字段组合或操作参数违反协议时。
 * @example
 * ```ts
 * const request = normalizeContextLookupRequest({
 *     kind: "context_lookup",
 *     operation: "directory_browse",
 *     limit: 10,
 * });
 * ```
 */
export function normalizeContextLookupRequest(
    value: unknown,
): ContextLookupRequest {
    if (!isRecord(value) || value.kind !== "context_lookup") {
        throw new ContextLookupProtocolError("kind must be context_lookup");
    }

    const op = value.operation;
    if (
        op !== undefined
        && op !== "history_search"
        && op !== "directory_browse"
        && op !== "directory_search"
        && op !== "source_expand"
    ) {
        throw new ContextLookupProtocolError(`operation is invalid: ${String(op)}`);
    }

    // 1. 传统历史搜索: history_search
    if (op === undefined || op === "history_search") {
        assertExactKeys(value, ["kind", "operation", "need", "question", "filters"]);
        if (
            value.need !== "conversation_history"
            && value.need !== "historical_execution"
            && value.need !== "decision_rationale"
        ) {
            throw new ContextLookupProtocolError("need is invalid");
        }
        if (
            typeof value.question !== "string"
            || value.question.trim().length === 0
            || value.question.length > CONTEXT_LOOKUP_MAX_QUESTION_LENGTH
        ) {
            throw new ContextLookupProtocolError(
                `question must be non-empty and at most ${CONTEXT_LOOKUP_MAX_QUESTION_LENGTH} characters`,
            );
        }

        const filters = value.filters === undefined ? undefined : normalizeContextLookupFilters(value.filters);
        return {
            kind: "context_lookup",
            ...(op !== undefined ? { operation: op } : {}),
            need: value.need,
            question: value.question.trim(),
            ...(filters === undefined ? {} : { filters }),
        };
    }

    if (op === "directory_browse" || op === "directory_search") {
        assertExactKeys(value, ["kind", "operation", "cursor", "limit", "category",
            ...(op === "directory_search" ? ["query"] : [])]);
        if (op === "directory_search") {
            assertBoundedString(value.query, "query", 512);
        }
        if (value.cursor !== undefined) assertBoundedString(value.cursor, "cursor", CONTEXT_LOOKUP_MAX_REF_CHARS);
        if (value.category !== undefined) assertBoundedString(value.category, "category", 64);
        if (value.limit !== undefined) assertLimit(value.limit, CONTEXT_LOOKUP_MAX_DIRECTORY_ENTRIES);
        return {
            kind: "context_lookup",
            operation: op,
            ...(typeof value.query === "string" ? { query: value.query.trim() } : {}),
            ...(value.cursor === undefined ? {} : { cursor: value.cursor.trim() }),
            ...(value.category === undefined ? {} : { category: value.category.trim() }),
            ...(value.limit === undefined ? {} : { limit: value.limit }),
        };
    }

    assertExactKeys(value, ["kind", "operation", "sourceRef", "offset", "limit"]);
    assertBoundedString(value.sourceRef, "sourceRef", CONTEXT_LOOKUP_MAX_REF_CHARS);
    const sourceRef = value.sourceRef.trim();
    parseContextSourceRef(sourceRef);
    if (value.offset !== undefined) assertNonNegativeSafeInteger(value.offset, "offset");
    if (value.limit !== undefined) assertLimit(value.limit, CONTEXT_LOOKUP_MAX_SOURCE_CHARS);
    return {
        kind: "context_lookup",
        operation: "source_expand",
        sourceRef,
        ...(value.offset === undefined ? {} : { offset: value.offset }),
        ...(value.limit === undefined ? {} : { limit: value.limit }),
    };
}

/**
 * 解析 Goal 历史中的类型化引用；不解析路径、URL 或其它 Goal。
 *
 * @param value - 已修整的来源引用，例如 "event:run-1:12"。
 * @returns 查询、结果校验与归属核验共用的引用组成字段。
 * @throws ContextLookupProtocolError 当格式或数值范围不符。
 * @example
 * ```ts
 * const source = parseContextSourceRef("event:run-1:12");
 * ```
 */
export function parseContextSourceRef(value: string):
    | { readonly kind: "stage"; readonly runId: string; readonly stageId: string }
    | { readonly kind: "note"; readonly noteId: string; readonly runId?: string }
    | { readonly kind: "event"; readonly runId: string; readonly sequence: number }
    | { readonly kind: "message"; readonly messageIndex: number } {
    assertBoundedString(value, "sourceRef", CONTEXT_LOOKUP_MAX_REF_CHARS);
    const [kind, first, last, ...rest] = value.split(":");
    if (rest.length === 0 && first !== undefined && validRefPart(first)
        && (last === undefined || validRefPart(last))) {
        if (kind === "stage" && last !== undefined) return { kind, runId: first, stageId: last };
        if (kind === "note") return last === undefined ? { kind, noteId: first } : { kind, runId: first, noteId: last };
        if (kind === "event" && last !== undefined && /^[1-9][0-9]*$/u.test(last)
            && Number.isSafeInteger(Number(last))) return { kind, runId: first, sequence: Number(last) };
        if (kind === "message" && last === undefined && /^(?:0|[1-9][0-9]*)$/u.test(first)
            && Number.isSafeInteger(Number(first))) return { kind, messageIndex: Number(first) };
    }
    throw new ContextLookupProtocolError("Invalid sourceRef format");
}

function validRefPart(value: string): boolean {
    return value !== "" && !/[\/\\\p{Cc}\s]/u.test(value);
}

function assertLimit(value: unknown, maximum: number): asserts value is number {
    assertNonNegativeSafeInteger(value, "limit");
    if (value < 1 || value > maximum) {
        throw new ContextLookupProtocolError("limit is outside the supported range for this operation");
    }
}

/** 校验结果是否可以安全地写入 Trajectory 并提供给下一轮模型。 */
export function validateContextLookupResult(
    value: unknown,
    lookupId: string,
    boundary: number,
): ContextLookupResult {
    assertNonEmptyString(lookupId, "lookupId");
    assertNonNegativeSafeInteger(boundary, "committedThroughSequence");
    if (!isRecord(value) || !["found", "not_found", "lookup_error"].includes(String(value.status))) {
        throw new ContextLookupProtocolError("lookup result status is invalid");
    }
    if (value.lookupId !== lookupId) {
        throw new ContextLookupProtocolError("lookup result lookupId does not match request");
    }

    if (value.status === "not_found") {
        assertExactKeys(value, [
            "status",
            "lookupId",
            "committedThroughSequence",
            "reason",
        ]);
        if (value.committedThroughSequence !== undefined) {
            assertNonNegativeSafeInteger(value.committedThroughSequence, "result boundary");
            if (value.committedThroughSequence > boundary) {
                throw new ContextLookupProtocolError("result boundary exceeds request boundary");
            }
        }
        if (value.reason !== undefined) {
            assertBoundedString(
                value.reason,
                "reason",
                CONTEXT_LOOKUP_MAX_REASON_LENGTH,
            );
        }
        return {
            status: "not_found",
            lookupId,
            ...(value.committedThroughSequence === undefined
                ? {}
                : { committedThroughSequence: value.committedThroughSequence }),
            ...(value.reason === undefined ? {} : { reason: value.reason }),
        };
    }

    if (value.status === "lookup_error") {
        assertExactKeys(value, [
            "status",
            "lookupId",
            "code",
            "message",
            "committedThroughSequence",
        ]);
        assertBoundedString(
            value.code,
            "error code",
            CONTEXT_LOOKUP_MAX_ERROR_CODE_LENGTH,
        );
        assertBoundedString(
            value.message,
            "error message",
            CONTEXT_LOOKUP_MAX_ERROR_MESSAGE_LENGTH,
        );
        if (value.committedThroughSequence !== undefined) {
            assertNonNegativeSafeInteger(value.committedThroughSequence, "result boundary");
            if (value.committedThroughSequence > boundary) {
                throw new ContextLookupProtocolError("result boundary exceeds request boundary");
            }
        }
        return {
            status: "lookup_error",
            lookupId,
            code: value.code,
            message: value.message,
            ...(value.committedThroughSequence === undefined
                ? {}
                : { committedThroughSequence: value.committedThroughSequence }),
        };
    }

    const operation = value.operation;
    if (operation !== undefined && operation !== "history_search" && operation !== "directory_browse"
        && operation !== "directory_search" && operation !== "source_expand") {
        throw new ContextLookupProtocolError("result operation is invalid");
    }
    const isHistorySearch = operation === undefined || operation === "history_search";
    const isDirectory = operation === "directory_browse" || operation === "directory_search";
    assertExactKeys(value, [
        "status", "lookupId", "committedThroughSequence", "queryHash", "indexVersion",
        "matches", "truncated", "sourceRunBoundaries", "operation",
        ...(isDirectory ? ["directoryEntries", "nextCursor", "hasMore"] : []),
        ...(operation === "source_expand" ? ["expandedSource"] : []),
    ]);
    assertNonNegativeSafeInteger(value.committedThroughSequence, "result boundary");
    if (value.committedThroughSequence > boundary) {
        throw new ContextLookupProtocolError("result boundary exceeds request boundary");
    }

    if (!Array.isArray(value.matches) || (isHistorySearch && value.matches.length === 0)) {
        throw new ContextLookupProtocolError("found result requires at least one match");
    }
    if (value.matches.length > CONTEXT_LOOKUP_MAX_MATCHES) {
        throw new ContextLookupProtocolError("found result contains more than " + CONTEXT_LOOKUP_MAX_MATCHES + " matches");
    }
    if (!isHistorySearch && value.matches.length !== 0) {
        throw new ContextLookupProtocolError("matches must be empty for directory and source results");
    }
    if (typeof value.truncated !== "boolean") {
        throw new ContextLookupProtocolError("found result truncated must be boolean");
    }
    if (value.queryHash !== undefined) {
        assertBoundedString(value.queryHash, "queryHash", 256);
    }
    if (value.indexVersion !== undefined) {
        assertBoundedString(value.indexVersion, "indexVersion", 128);
    }
    const sourceRunBoundaries = value.sourceRunBoundaries === undefined
        ? undefined
        : normalizeSourceRunBoundaries(value.sourceRunBoundaries, boundary);
    const boundaryByRun = new Map(
        (sourceRunBoundaries ?? []).map((source) => [source.runId, source.committedThroughSequence]),
    );
    const matches = value.matches.map((match, index) => validateContextLookupMatch(
        match,
        boundaryByRun.get(isRecord(match) && typeof match.runId === "string" ? match.runId : "") ?? boundary,
        index,
    ));
    const documentIds = new Set<string>();
    const sourceEventIds = new Set<string>();
    for (const match of matches) {
        if (documentIds.has(match.documentId)) {
            throw new ContextLookupProtocolError(
                `found result contains duplicate document ${match.documentId}`,
            );
        }
        documentIds.add(match.documentId);
        for (const eventId of match.sourceEventIds) {
            if (sourceEventIds.has(eventId)) {
                throw new ContextLookupProtocolError(
                    `found result contains duplicate source event ${eventId}`,
                );
            }
            sourceEventIds.add(eventId);
        }
    }
    if (matches.some((match) => match.truncated) && !value.truncated) {
        throw new ContextLookupProtocolError(
            "found result must mark truncation when a match preview is truncated",
        );
    }
    const navigation = isDirectory
        ? validateDirectoryResult(value, boundaryByRun)
        : operation === "source_expand"
            ? { expandedSource: validateExpandedSource(value.expandedSource, boundaryByRun, value.truncated) }
            : {};
    const result: ContextLookupResult = {
        status: "found",
        lookupId,
        committedThroughSequence: value.committedThroughSequence,
        ...(value.queryHash === undefined ? {} : { queryHash: value.queryHash }),
        ...(value.indexVersion === undefined ? {} : { indexVersion: value.indexVersion }),
        matches,
        truncated: value.truncated,
        ...(sourceRunBoundaries === undefined ? {} : { sourceRunBoundaries }),
        ...(operation === undefined ? {} : { operation }),
        ...navigation,
    } as const;
    if (Buffer.byteLength(JSON.stringify(result), "utf8") > CONTEXT_LOOKUP_MAX_RESULT_BYTES) {
        throw new ContextLookupProtocolError(
            `found result exceeds ${CONTEXT_LOOKUP_MAX_RESULT_BYTES} UTF-8 bytes`,
        );
    }
    return result;
}

function validateDirectoryResult(value: Record<string, unknown>, boundaries: ReadonlyMap<string, number>) {
    if (!Array.isArray(value.directoryEntries) || value.directoryEntries.length > CONTEXT_LOOKUP_MAX_DIRECTORY_ENTRIES
        || typeof value.hasMore !== "boolean" || value.truncated !== false
        || value.hasMore !== (value.nextCursor !== undefined)) {
        throw new ContextLookupProtocolError("directory result has invalid entries or pagination");
    }
    if (value.nextCursor !== undefined) assertBoundedString(value.nextCursor, "nextCursor", CONTEXT_LOOKUP_MAX_REF_CHARS);
    if (value.hasMore && value.directoryEntries.length === 0) {
        throw new ContextLookupProtocolError("a continued directory page must advance");
    }
    const seen = new Set<string>();
    const directoryEntries: readonly GoalContextDirectoryEntry[] = value.directoryEntries.map((entry: unknown) => {
        if (!isRecord(entry)) throw new ContextLookupProtocolError("directory entry must be an object");
        assertExactKeys(entry, [
            "sourceRef", "category", "runId", "stageId", "title", "status", "summary",
            "sourceDescription", "superseded", "supersedesNoteId",
        ]);
        assertBoundedString(entry.sourceRef, "sourceRef", CONTEXT_LOOKUP_MAX_REF_CHARS);
        assertBoundedString(entry.runId, "runId", CONTEXT_LOOKUP_MAX_REF_CHARS);
        assertBoundedString(entry.title, "title", CONTEXT_LOOKUP_MAX_TITLE_CHARS);
        assertBoundedString(entry.sourceDescription, "sourceDescription", CONTEXT_LOOKUP_MAX_TITLE_CHARS);
        if (entry.summary !== undefined) assertBoundedString(entry.summary, "summary", CONTEXT_LOOKUP_MAX_TITLE_CHARS);
        if (entry.stageId !== undefined) assertBoundedString(entry.stageId, "stageId", CONTEXT_LOOKUP_MAX_REF_CHARS);
        if (entry.supersedesNoteId !== undefined) assertBoundedString(entry.supersedesNoteId, "supersedesNoteId", CONTEXT_LOOKUP_MAX_REF_CHARS);
        if (entry.superseded !== undefined && typeof entry.superseded !== "boolean") {
            throw new ContextLookupProtocolError("invalid directory entry superseded flag");
        }
        const ref = parseContextSourceRef(entry.sourceRef);
        if (typeof entry.status !== "string" || typeof entry.category !== "string"
            || !boundaries.has(entry.runId) || seen.has(entry.sourceRef) ||
            (entry.category === "stage"
                ? ref.kind !== "stage" || ref.runId !== entry.runId || ref.stageId !== entry.stageId
                    || !["executing", "accepted", "rejected"].includes(entry.status)
                : !["decision", "user_emphasis"].includes(entry.category) || ref.kind !== "note"
                    || (ref.runId !== undefined && ref.runId !== entry.runId)
                    || !["active", "superseded"].includes(entry.status))) {
            throw new ContextLookupProtocolError("directory entry has inconsistent source identity");
        }
        seen.add(entry.sourceRef);
        return Object.freeze({ ...entry }) as unknown as GoalContextDirectoryEntry;
    });
    return { directoryEntries: Object.freeze(directoryEntries), hasMore: value.hasMore,
        ...(value.nextCursor === undefined ? {} : { nextCursor: value.nextCursor }) };
}

function validateExpandedSource(
    source: unknown,
    boundaries: ReadonlyMap<string, number>,
    truncated: boolean,
): GoalContextExpandedSource {
    if (!isRecord(source)) throw new ContextLookupProtocolError("expanded source must be an object");
    assertExactKeys(source, [
        "sourceRef", "kind", "runId", "title", "content", "status", "truncated", "nextOffset", "totalLength", "metadata",
    ]);
    assertBoundedString(source.sourceRef, "sourceRef", CONTEXT_LOOKUP_MAX_REF_CHARS);
    assertBoundedString(source.title, "title", CONTEXT_LOOKUP_MAX_TITLE_CHARS);
    assertNonNegativeSafeInteger(source.totalLength, "totalLength");
    if (typeof source.content !== "string" || source.content.length > CONTEXT_LOOKUP_MAX_SOURCE_CHARS
        || source.content.length > source.totalLength || source.truncated !== truncated) {
        throw new ContextLookupProtocolError("expanded source content or truncation is invalid");
    }
    if (truncated) {
        assertNonNegativeSafeInteger(source.nextOffset, "nextOffset");
        if (source.content.length === 0 || source.nextOffset < source.content.length
            || source.nextOffset >= source.totalLength) {
            throw new ContextLookupProtocolError("expanded source pagination does not advance");
        }
    } else if (source.nextOffset !== undefined) {
        throw new ContextLookupProtocolError("completed source page must not return nextOffset");
    }
    const ref = parseContextSourceRef(source.sourceRef);
    if (ref.kind !== source.kind || typeof source.status !== "string" || !isRecord(source.metadata)) {
        throw new ContextLookupProtocolError("expanded source metadata is invalid");
    }
    const meta = source.metadata;
    const runBoundary = typeof source.runId === "string" ? boundaries.get(source.runId) : undefined;
    const wrongRun = "runId" in ref && ref.runId !== undefined && ref.runId !== source.runId;
    if (wrongRun || (ref.kind === "message" ? source.runId !== undefined : runBoundary === undefined)) {
        throw new ContextLookupProtocolError("expanded source Run is not in its committed boundaries");
    }
    switch (ref.kind) {
        case "stage":
            assertExactKeys(meta, ["stageId", "revision", "firstSequence", "lastSequence"]);
            assertNonNegativeSafeInteger(meta.revision, "revision");
            assertNonNegativeSafeInteger(meta.firstSequence, "firstSequence");
            assertNonNegativeSafeInteger(meta.lastSequence, "lastSequence");
            if (meta.stageId !== ref.stageId || meta.revision < 1 || meta.firstSequence < 1
                || meta.lastSequence < meta.firstSequence || meta.lastSequence > runBoundary!
                || !["executing", "accepted", "rejected"].includes(source.status)) {
                throw new ContextLookupProtocolError("expanded stage metadata is inconsistent");
            }
            break;
        case "note":
            assertExactKeys(meta, ["noteId", "category", "revision"]);
            assertNonNegativeSafeInteger(meta.revision, "revision");
            if (meta.noteId !== ref.noteId || meta.revision < 1
                || (meta.category !== "decision" && meta.category !== "user_emphasis")
                || !["active", "superseded"].includes(source.status)) {
                throw new ContextLookupProtocolError("expanded note metadata is inconsistent");
            }
            break;
        case "event":
            assertExactKeys(meta, ["eventType", "sequence", "eventId"]);
            assertBoundedString(meta.eventId, "eventId", CONTEXT_LOOKUP_MAX_REF_CHARS);
            if (meta.sequence !== ref.sequence || ref.sequence > runBoundary!
                || (meta.eventType !== "tool_finished" && meta.eventType !== "observation_recorded")
                || source.status !== "committed") {
                throw new ContextLookupProtocolError("expanded event metadata is inconsistent");
            }
            break;
        case "message":
            assertExactKeys(meta, ["messageIndex", "role", "contentHash"]);
            assertBoundedString(meta.contentHash, "contentHash", CONTEXT_LOOKUP_MAX_REF_CHARS);
            if (meta.messageIndex !== ref.messageIndex || (meta.role !== "assistant" && meta.role !== "user")
                || source.status !== "committed") {
                throw new ContextLookupProtocolError("expanded message metadata is inconsistent");
            }
            break;
    }
    return Object.freeze({ ...source, metadata: Object.freeze({ ...meta }) }) as unknown as GoalContextExpandedSource;
}

function assertNavigationMatchesRequest(
    result: Extract<ContextLookupResult, { readonly status: "found" }>,
    request: ContextLookupRequest,
): void {
    if ((result.operation ?? "history_search") !== (request.operation ?? "history_search")) {
        throw new ContextLookupProtocolError("result operation does not match the lookup request");
    }
    if (result.expandedSource !== undefined) {
        const source = result.expandedSource;
        const from = Math.min(request.offset ?? 0, source.totalLength);
        const end = from + source.content.length;
        if (source.sourceRef !== request.sourceRef || source.content.length > (request.limit ?? CONTEXT_LOOKUP_MAX_SOURCE_CHARS)
            || source.truncated !== (end < source.totalLength) || end > source.totalLength
            || (source.truncated && source.nextOffset !== end)) {
            throw new ContextLookupProtocolError("expanded source result does not match the requested page");
        }
    }
    if (result.directoryEntries !== undefined && (result.directoryEntries.length > (request.limit ?? CONTEXT_LOOKUP_MAX_DIRECTORY_ENTRIES)
        || (request.category !== undefined && request.category !== "all"
            && result.directoryEntries.some(entry => entry.category !== request.category)))) {
        throw new ContextLookupProtocolError("directory result does not match the requested page");
    }
}

/**
 * 规范化检索结果并补齐当前请求的 query hash、索引版本和缺省边界。
 *
 * @param value - 检索端口返回的未知 DTO。
 * @param lookupId - Runtime 为当前查询计算的稳定 ID。
 * @param boundary - 当前 Snapshot 的 committed boundary。
 * @param request - 可选规范化请求；提供时会补齐 found 的 query hash。
 * @returns 可提交 Trajectory 且不共享输入引用的结果。
 * @throws ContextLookupProtocolError 当结果不符合有界协议时。
 * @example
 * ```ts
 * const result = normalizeContextLookupResult(raw, lookupId, boundary, request);
 * ```
 */
export function normalizeContextLookupResult(
    value: unknown,
    lookupId: string,
    boundary: number,
    request?: ContextLookupRequest,
): ContextLookupResult {
    const result = validateContextLookupResult(value, lookupId, boundary);
    if (result.status === "found") {
        if (request !== undefined) assertNavigationMatchesRequest(result, request);
        return Object.freeze({
            ...result,
            ...(result.queryHash === undefined && request === undefined
                ? {}
                : {
                    queryHash: result.queryHash
                        ?? createContextLookupQueryHash(request!),
                }),
            indexVersion: result.indexVersion
                ?? CONTEXT_LOOKUP_DEFAULT_INDEX_VERSION,
            ...(result.sourceRunBoundaries === undefined
                ? {}
                : { sourceRunBoundaries: Object.freeze(result.sourceRunBoundaries.map((source) => Object.freeze({ ...source }))) }),
            matches: Object.freeze(result.matches.map((match) => Object.freeze({
                ...match,
                ...(match.adjacent === undefined ? {} : { adjacent: match.adjacent }),
                matchedFields: Object.freeze([...match.matchedFields]),
                sourceEventIds: Object.freeze([...match.sourceEventIds]),
                ...(match.source === undefined
                    ? {}
                    : { source: structuredClone(match.source) }),
            }))),
        });
    }
    if (result.committedThroughSequence === undefined) {
        return Object.freeze({ ...result, committedThroughSequence: boundary });
    }
    return result;
}

/** 为规范化请求计算不含 Goal/Run 的稳定 query hash。 */
export function createContextLookupQueryHash(
    request: ContextLookupRequest,
): string {
    const normalized = normalizeContextLookupRequest(request);
    const canonical = canonicalJson({
        version: CONTEXT_LOOKUP_RESULT_VERSION,
        request: normalized,
    });
    return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function normalizeContextLookupFilters(value: unknown): ContextLookupFilters | undefined {
    if (!isRecord(value)) {
        throw new ContextLookupProtocolError("filters must be an object");
    }
    const allowed = new Set([
        "eventTypes",
        "toolIds",
        "actionIds",
        "stepIndexes",
        "paths",
        "errorCodes",
        "objectIds",
        "sequenceRange",
    ]);
    if (Object.keys(value).some((key) => !allowed.has(key))) {
        throw new ContextLookupProtocolError("filters contains unknown fields");
    }
    const result: ContextLookupFilters = {
        ...(value.eventTypes === undefined ? {} : { eventTypes: normalizeStringList(value.eventTypes, "eventTypes") }),
        ...(value.toolIds === undefined ? {} : { toolIds: normalizeStringList(value.toolIds, "toolIds") }),
        ...(value.actionIds === undefined ? {} : { actionIds: normalizeStringList(value.actionIds, "actionIds") }),
        ...(value.stepIndexes === undefined ? {} : { stepIndexes: normalizeIntegerList(value.stepIndexes, "stepIndexes") }),
        ...(value.paths === undefined ? {} : { paths: normalizeStringList(value.paths, "paths") }),
        ...(value.errorCodes === undefined ? {} : { errorCodes: normalizeStringList(value.errorCodes, "errorCodes") }),
        ...(value.objectIds === undefined ? {} : { objectIds: normalizeStringList(value.objectIds, "objectIds") }),
        ...(value.sequenceRange === undefined ? {} : { sequenceRange: normalizeSequenceRange(value.sequenceRange) }),
    };
    const nonEmpty = Object.fromEntries(Object.entries(result).filter(([, item]) =>
        !Array.isArray(item) || item.length > 0,
    )) as ContextLookupFilters;
    return Object.keys(nonEmpty).length === 0 ? undefined : nonEmpty;
}

function normalizeStringList(value: unknown, field: string): readonly string[] {
    if (!Array.isArray(value) || value.length > CONTEXT_LOOKUP_MAX_FILTER_ITEMS) {
        throw new ContextLookupProtocolError(
            `${field} must contain at most ${CONTEXT_LOOKUP_MAX_FILTER_ITEMS} items`,
        );
    }
    const normalized = value.map((item) => {
        if (typeof item !== "string" || item.trim().length === 0) {
            throw new ContextLookupProtocolError(`${field} must contain non-empty strings`);
        }
        return item.trim();
    });
    return uniqueSorted(normalized);
}

function normalizeIntegerList(value: unknown, field: string): readonly number[] {
    if (!Array.isArray(value) || value.length > CONTEXT_LOOKUP_MAX_FILTER_ITEMS) {
        throw new ContextLookupProtocolError(
            `${field} must contain at most ${CONTEXT_LOOKUP_MAX_FILTER_ITEMS} items`,
        );
    }
    const normalized = value.map((item) => {
        if (!Number.isSafeInteger(item) || (item as number) < 0) {
            throw new ContextLookupProtocolError(`${field} must contain non-negative integers`);
        }
        return item as number;
    });
    return [...new Set(normalized)].sort((left, right) => left - right);
}

function normalizeSequenceRange(value: unknown): { readonly from: number; readonly to: number } {
    if (!isRecord(value)
        || Object.keys(value).some((key) => key !== "from" && key !== "to")
        || !Number.isSafeInteger(value.from)
        || !Number.isSafeInteger(value.to)
        || (value.from as number) < 0
        || (value.to as number) < (value.from as number)
    ) {
        throw new ContextLookupProtocolError("sequenceRange must be a valid non-inverted range");
    }
    return { from: value.from as number, to: value.to as number };
}

function validateContextLookupMatch(
    value: unknown,
    boundary: number,
    index: number,
): ContextLookupMatch {
    if (!isRecord(value)) {
        throw new ContextLookupProtocolError(`matches[${index}] must be an object`);
    }
    assertExactKeys(value, [
        "documentId",
        "goalId",
        "runId",
        "firstSequence",
        "lastSequence",
        "matchedFields",
        "score",
        "preview",
        "truncated",
        "adjacent",
        "historical",
        "sourceEventIds",
        "source",
    ]);
    const sourceCandidate = isRecord(value.source) ? value.source : undefined;
    for (const [field, valueToCheck] of [["documentId", value.documentId], ["goalId", value.goalId], ["runId", value.runId]] as const) {
        assertNonEmptyString(valueToCheck, field);
    }
    assertBoundedString(
        value.preview,
        "preview",
        CONTEXT_LOOKUP_MAX_PREVIEW_LENGTH,
    );
    if (
        !Number.isSafeInteger(value.firstSequence)
        || !Number.isSafeInteger(value.lastSequence)
        || (sourceCandidate?.kind === "conversation" ? (value.firstSequence as number) < 0 : (value.firstSequence as number) <= 0)
        || (value.lastSequence as number) < (value.firstSequence as number)
        || (sourceCandidate?.kind !== "conversation" && (value.lastSequence as number) > boundary)
    ) {
        throw new ContextLookupProtocolError(`matches[${index}] sequence range is invalid`);
    }
    if (!Array.isArray(value.matchedFields)) {
        throw new ContextLookupProtocolError(`matches[${index}] matchedFields is invalid`);
    }
    const fields = uniqueSorted(value.matchedFields.map((field) => {
        if (typeof field !== "string" || !CONTEXT_LOOKUP_MATCHED_FIELDS.has(field as ContextLookupMatchedField)) {
            throw new ContextLookupProtocolError(`matches[${index}] matchedFields contains an unknown field`);
        }
        return field as ContextLookupMatchedField;
    })) as readonly ContextLookupMatchedField[];
    if (typeof value.score !== "number" || !Number.isFinite(value.score) || value.score < 0) {
        throw new ContextLookupProtocolError(`matches[${index}] score is invalid`);
    }
    if (typeof value.truncated !== "boolean" || value.historical !== true) {
        throw new ContextLookupProtocolError(`matches[${index}] truncation/history flags are invalid`);
    }
    if (value.adjacent !== undefined && typeof value.adjacent !== "boolean") {
        throw new ContextLookupProtocolError(`matches[${index}] adjacent flag is invalid`);
    }
    if (fields.length === 0 && value.adjacent !== true) {
        throw new ContextLookupProtocolError(`matches[${index}] matchedFields is empty`);
    }
    if (value.adjacent === true && value.score !== 0) {
        throw new ContextLookupProtocolError(
            `matches[${index}] adjacent score must be zero`,
        );
    }
    const source = value.source;
    if (source !== undefined) {
        if (!isRecord(source)) {
            throw new ContextLookupProtocolError(`matches[${index}].source is invalid`);
        }
        if (source.kind === "conversation") {
            if (!Number.isSafeInteger(source.messageIndex) || (source.messageIndex as number) < 0
                || (source.role !== "user" && source.role !== "assistant")
                || typeof source.contentHash !== "string" || source.contentHash.length === 0) {
                throw new ContextLookupProtocolError(`matches[${index}].source is invalid`);
            }
        } else if (source.kind === "trajectory") {
            if (!Number.isSafeInteger(source.firstSequence)
                || !Number.isSafeInteger(source.lastSequence)
                || (source.firstSequence as number) <= 0
                || (source.lastSequence as number) < (source.firstSequence as number)
                || (source.lastSequence as number) > boundary
                || !Array.isArray(source.sourceEventIds)
                || source.sourceEventIds.length === 0
                || source.sourceEventIds.some((eventId) => typeof eventId !== "string" || eventId.trim().length === 0)) {
                throw new ContextLookupProtocolError(`matches[${index}].source is invalid`);
            }
        } else {
            throw new ContextLookupProtocolError(`matches[${index}].source is invalid`);
        }
    }
    if (!Array.isArray(value.sourceEventIds) || (value.sourceEventIds.length === 0 && source === undefined)) {
        throw new ContextLookupProtocolError(`matches[${index}] sourceEventIds is empty`);
    }
    const sourceEventIds = uniqueSorted((value.sourceEventIds as unknown[] ?? []).map((eventId) => {
        assertNonEmptyString(eventId, `matches[${index}].sourceEventIds`);
        return eventId;
    }));
    const documentId = value.documentId as string;
    const goalId = value.goalId as string;
    const runId = value.runId as string;
    const firstSequence = value.firstSequence as number;
    const lastSequence = value.lastSequence as number;
    const preview = value.preview as string;
    const truncated = value.truncated as boolean;
    const validatedSource = source === undefined ? undefined : structuredClone(source) as ContextLookupMatch["source"];
    return {
        documentId,
        goalId,
        runId,
        firstSequence,
        lastSequence,
        matchedFields: fields,
        score: roundScore(value.score),
        preview,
        truncated,
        ...(value.adjacent === undefined ? {} : { adjacent: value.adjacent }),
        historical: true,
        sourceEventIds,
        ...(validatedSource === undefined ? {} : { source: validatedSource }),
    };
}

function normalizeSourceRunBoundaries(
    value: unknown,
    maximumBoundary: number,
): readonly ContextLookupRunBoundary[] {
    if (!Array.isArray(value) || value.length === 0) {
        throw new ContextLookupProtocolError("sourceRunBoundaries must be a non-empty array");
    }
    const seen = new Set<string>();
    const boundaries = value.map((entry, index) => {
        if (
            !isRecord(entry)
            || Object.keys(entry).some((key) => key !== "runId" && key !== "committedThroughSequence")
            || typeof entry.runId !== "string"
            || entry.runId.trim().length === 0
            || !Number.isSafeInteger(entry.committedThroughSequence)
            || (entry.committedThroughSequence as number) < 0
            || (entry.committedThroughSequence as number) > maximumBoundary
            || seen.has(entry.runId)
        ) {
            throw new ContextLookupProtocolError(`sourceRunBoundaries[${index}] is invalid`);
        }
        seen.add(entry.runId);
        return {
            runId: entry.runId,
            committedThroughSequence: entry.committedThroughSequence as number,
        };
    });
    return Object.freeze(boundaries);
}

function assertExactKeys(value: Record<string, unknown>, keys: readonly string[]): void {
    const expected = new Set(keys);
    const actual = Object.keys(value);
    if (actual.some((key) => !expected.has(key))) {
        throw new ContextLookupProtocolError("object contains unknown fields");
    }
}

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new ContextLookupProtocolError(`${field} must be a non-empty string`);
    }
}

function assertBoundedString(
    value: unknown,
    field: string,
    maximumLength: number,
): asserts value is string {
    assertNonEmptyString(value, field);
    if (value.length > maximumLength) {
        throw new ContextLookupProtocolError(
            `${field} exceeds ${maximumLength} characters`,
        );
    }
}

function assertNonNegativeSafeInteger(value: unknown, field: string): asserts value is number {
    if (!Number.isSafeInteger(value) || (value as number) < 0) {
        throw new ContextLookupProtocolError(`${field} must be a non-negative safe integer`);
    }
}

function uniqueSorted(values: readonly string[]): readonly string[] {
    return [...new Set(values)].sort(compareCodeUnits);
}
