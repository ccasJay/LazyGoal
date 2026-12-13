import type { BrowserGoalFileEditor } from "../../../../packages/web-contracts/src";
import { BrowserApiError, browserApi } from "../api";
import { draftTextDigest } from "../control/draft-start";
import type { FilesScope } from "./files-context";
import type { ReviewLocation } from "./files-state";
import { fileError } from "./file-errors";

type CurrentFile = { text: string; writable?: BrowserGoalFileEditor; readOnlyReason?: string };

function readOnlyReason(error: unknown) {
  if (error instanceof BrowserApiError) {
    switch (error.code) {
      case "file_metadata_unsupported":
        return "This editor can’t preserve the file’s permissions or metadata. Copy the text or use an external editor.";
      case "file_not_writable": case "file_access_denied":
        return "This file can’t be replaced here. You can still copy the text.";
      case "file_version_changed":
        return "This file changed while opening. Reload to check the latest version.";
      case "file_mixed_line_endings": case "file_recovery_unavailable":
        return fileError(error);
    }
  }
  return "Could not verify that this file can be saved safely. Reload to try again.";
}

/** 当前文件和磁盘比较均先请求编辑许可；拒绝后独立授权的文本只能用于阅读。 */
export async function readCurrentFile(scope: FilesScope, path: string, signal?: AbortSignal): Promise<CurrentFile> {
  const { projectId, goalId } = scope;
  let writable: BrowserGoalFileEditor;
  try {
    writable = await browserApi.goalFileEditor(projectId, goalId, path, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    const disk = await browserApi.goalFileText(projectId, goalId, path, signal);
    if (disk.path !== path) throw new Error("File location mismatch");
    return { text: disk.text, readOnlyReason: readOnlyReason(error) };
  }
  if (writable.path !== path) throw new Error("File location mismatch");
  return { text: writable.text, writable };
}

/** 只在本次授权读取的正文和画面实际显示的文档都匹配写后快照时定位。 */
export async function locateReviewedLine(review: ReviewLocation, disk: string, draft?: string): Promise<{ line?: number; notice?: string }> {
  if (draft !== undefined && draft !== disk) {
    return { notice: "Showing your existing draft. It differs from the disk file." };
  }
  const digest = await draftTextDigest(disk).catch(() => undefined);
  if (!review.digest || !digest) return { notice: "Could not verify the current file against this Run." };
  if (digest !== review.digest) return { notice: "The current file differs from this Run. The recorded diff is still available." };
  const { line } = review;
  if (line === undefined) return {};
  const lines = disk.split(/\r\n|\r|\n/u);
  if (line < 1 || line > lines.length || (line === lines.length && lines.at(-1) === "")) {
    return { notice: "The recorded line is no longer in this file." };
  }
  return { line };
}
