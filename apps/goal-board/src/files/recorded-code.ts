import type { BrowserActivityToolLifecycleEntry, BrowserTrajectoryDetail } from "../../../../packages/web-contracts/src";
import { isRecord } from "../../../../packages/web-contracts/src";
import type { RecordedCode } from "./files-state";

export type ReadIdentity = { goalId: string; runId: string; actionId: string; sequence: number; watermark: number };
type ReadDetail = (sequence: number, watermark: number) => Promise<BrowserTrajectoryDetail>;

function matching(detail: BrowserTrajectoryDetail, key: ReadIdentity, sequence: number): boolean {
  return detail.event.goalId === key.goalId && detail.event.runId === key.runId &&
    detail.correlation.actionId === key.actionId && detail.event.sequence === sequence && sequence <= key.watermark &&
    detail.committedThroughSequence === key.watermark;
}

/** 只读取该次调用在当前 Activity 水位实际提交的 Observation；相关 Tool 结果不能代替它。 */
export async function readRecordedCode(key: ReadIdentity, readDetail: ReadDetail): Promise<RecordedCode> {
  const origin = await readDetail(key.sequence, key.watermark);
  const sequence = origin.related.observation;
  if (!matching(origin, key, key.sequence) || sequence === undefined || !origin.observationConfirmed || sequence > key.watermark) {
    throw new Error("No committed read result is available.");
  }
  const detail = sequence === key.sequence ? origin : await readDetail(sequence, key.watermark);
  const observation = detail.event.payload.observation;
  if (!matching(detail, key, sequence) || !detail.observationConfirmed || detail.related.observation !== sequence ||
      detail.event.eventType !== "observation_recorded" || detail.event.payload.type !== "observation_recorded" ||
      detail.event.payload.actionId !== key.actionId || !isRecord(observation) || observation.kind !== "success") {
    throw new Error("No successful read was recorded for this call.");
  }
  const output = observation.output;
  const input = detail.input;
  if (!isRecord(output) || typeof output.path !== "string" || typeof output.text !== "string" ||
      typeof output.startLine !== "number" || !Number.isSafeInteger(output.startLine) || output.startLine < 1 ||
      typeof output.endLine !== "number" || !Number.isSafeInteger(output.endLine) || output.endLine < output.startLine ||
      typeof output.eof !== "boolean" || typeof output.truncated !== "boolean" ||
      !isRecord(input) || input.path !== output.path) throw new Error("This read has no complete recorded text.");
  return { goalId: key.goalId, runId: key.runId, actionId: key.actionId, eventId: detail.event.eventId, watermark: key.watermark, sequence, path: output.path, text: output.text,
    startLine: output.startLine, endLine: output.endLine, eof: output.eof, truncated: output.truncated,
    continuation: typeof input.cursor === "string",
    requestedStart: typeof input.startLine === "number" ? input.startLine : undefined,
    requestedEnd: typeof input.endLine === "number" ? input.endLine : undefined };
}

export function previewLines(record: RecordedCode): string[] {
  if (!record.text) return [];
  return record.text.split(/\r\n|\n|\r/u).slice(0, Math.min(6, record.endLine - record.startLine + 1));
}
/** 只取可见行在原记录中的前缀，复制时不添加行号、不改写实际换行。 */
export function previewText(text: string, lines: readonly string[]): string {
  let offset = 0;
  for (const line of lines) {
    offset += line.length;
    if (text.startsWith("\r\n", offset)) offset += 2;
    else if (text[offset] === "\r" || text[offset] === "\n") offset++;
  }
  return text.slice(0, offset);
}

export function requestRange(record: RecordedCode): string {
  if (record.continuation) return "Continuation";
  return record.requestedEnd === undefined ? `From ${record.requestedStart ?? 1}` : `${record.requestedStart ?? 1}–${record.requestedEnd}`;
}


/** 文件片段已证明普通成功后，仅保留会改变审阅判断的权限、失败和后续尝试。 */
export function readLifecycle(entries: readonly BrowserActivityToolLifecycleEntry[], verified: boolean) {
  return !verified ? entries : entries.filter(row => row.detail !== undefined || !(
    row.kind === "approval" && row.title === "Action approved" ||
    row.kind === "execution" && row.title === "Tool started" ||
    row.kind === "retry" && row.title === "Tool attempt 1 started" ||
    row.kind === "result" && row.title === "Result saved"));
}
