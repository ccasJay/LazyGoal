import { isAbsolute, relative } from "node:path";
import { canonicalJson, isRecord, type JsonValue } from "../../packages/contracts/src/index";
import type { TrajectoryEvent } from "../../packages/runtime/src/index";
import type { SearchCase } from "./file-search.cases";

function returnedPaths(output: Record<string, unknown>): string[] {
    if (typeof output.path === "string") return [output.path];
    if (Array.isArray(output.paths)) return output.paths.filter(path => typeof path === "string");
    const items = output.matches ?? output.entries;
    if (!Array.isArray(items)) return [];
    return items.flatMap(item => isRecord(item) && typeof item.path === "string" && item.type !== "directory"
        ? [item.path] : []);
}

/** 以已提交的工具返回顺序找出首次命中和集齐目标的成本，不把请求参数或模型复述算作证据。 */
export function measure(task: SearchCase, events: readonly TrajectoryEvent[], workspace: string) {
    const targets = new Set(task.targets.map(target => target.path));
    const seen = new Set<string>();
    const requests = new Map<string, { input: JsonValue; started: number }>();
    const unique = new Set<string>();
    let repeatedCalls = 0;
    let callsToFirstHit: number | null = null;
    let callsToAllHits: number | null = null;
    let firstHitMs: number | null = null;
    let allHitsMs: number | null = null;
    let runStart: number | undefined;
    let readChars = 0;
    let returnedBytes = 0;
    const tools = [];
    for (const { payload, occurredAt } of events) {
        if (payload.type === "run_started") runStart = Date.parse(occurredAt);
        if (payload.type === "tool_started") {
            requests.set(payload.actionId, { input: payload.input, started: Date.parse(occurredAt) });
        }
        if (payload.type !== "tool_finished") continue;
        const { actionId, toolId, observation } = payload;
        const request = requests.get(actionId);
        const input = request?.input;
        if (input !== undefined) {
            const key = toolId + canonicalJson(input);
            if (unique.has(key)) repeatedCalls++;
            unique.add(key);
        }
        const output = observation.kind === "success" && isRecord(observation.output) ? observation.output : {};
        const paths = returnedPaths(output).map(path => isAbsolute(path) ? relative(workspace, path) : path.replace(/^\.\//, ""));
        const hits = [...new Set(paths.filter(path => targets.has(path)))];
        for (const path of hits) seen.add(path);
        const bytes = Buffer.byteLength(JSON.stringify(observation));
        returnedBytes += bytes;
        if (toolId === "read_file" && typeof output.text === "string") readChars += output.text.length;
        tools.push({
            id: toolId, outcome: observation.kind, bytes, hits,
            elapsedMs: request ? Date.parse(occurredAt) - request.started : null,
            query: isRecord(input) ? input.query ?? input.pattern : undefined,
            path: isRecord(input) && typeof input.path === "string" && !isAbsolute(input.path) ? input.path : undefined,
            truncated: output.truncated === true,
            scannedEntries: output.scannedEntries, scannedFiles: output.scannedFiles,
        });
        if (callsToFirstHit === null && seen.size > 0) {
            callsToFirstHit = tools.length;
            if (runStart !== undefined) firstHitMs = Date.parse(occurredAt) - runStart;
        }
        if (callsToAllHits === null && seen.size === targets.size) {
            callsToAllHits = tools.length;
            if (runStart !== undefined) allHitsMs = Date.parse(occurredAt) - runStart;
        }
    }
    return {
        toolCalls: tools.length, callsToFirstHit, callsToAllHits, firstHitMs, allHitsMs,
        repeatedCalls, readChars, returnedBytes, tools,
        unseen: [...targets].filter(path => !seen.has(path)),
    };
}

export function grade(task: SearchCase, answer: string, unseen: readonly string[]) {
    let value: unknown;
    try {
        value = JSON.parse(answer.trim());
    } catch {
        value = null;
    }
    const paths = Array.isArray(value) && value.every(path => typeof path === "string") ? value : null;
    const valid = paths !== null;
    const submitted = new Set<string>(paths);
    const expected = new Set(task.targets.map(target => target.path));
    const missing = [...expected].filter(path => !submitted.has(path));
    const extra = [...submitted].filter(path => !expected.has(path));
    const correct = expected.size - missing.length;
    return {
        passed: valid && missing.length === 0 && extra.length === 0 && unseen.length === 0,
        valid, missing, extra,
        precision: submitted.size ? correct / submitted.size : 0,
        recall: correct / expected.size,
    };
}
