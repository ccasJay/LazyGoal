import { createHash } from "node:crypto";
import { canonicalJson } from "../../../packages/contracts/src/index";
import {
    architectureContextBinding,
    approvedArchitectureGroupingText,
    describeArchitectureTarget,
    scanArchitectureEvidence,
    checkRelativePath,
    decodeGoalText,
    GoalFileError,
    readGoalText,
    resolveGoalFileScope,
    type GoalFileRoot,
    type ReviewedProposal,
} from "../../../packages/browser/src/index";
import { isGoalTextAttachments, type GoalTextAttachment } from "../../../packages/runtime/src/index";
import {
    decodeArchitectureCitation,
    type BrowserTextAttachment,
    type BrowserTextAttachmentError,
} from "../../../packages/web-contracts/src/index";

const MAX_COUNT = 4;
const MAX_BYTES = 32 * 1024;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

/** 去重比较原始提交内容；已受理的引用不会在重试时重读磁盘。 */
export function textAttachmentsDigest(attachments: readonly BrowserTextAttachment[] | undefined): string | undefined {
    return attachments?.length ? hash(canonicalJson(attachments)) : undefined;
}

/**
 * 在提交边界解析附件：外部文件和编辑选区只消费显式给出的字节；
 * 磁盘引用只从当前项目的 Goal 执行根读取，并固化为可重放的正文。
 */
export async function resolveTextAttachments(
    attachments: readonly BrowserTextAttachment[] | undefined,
    workspace?: { readonly goalId: string; readonly resolveRoot: (goalId: string) => Promise<GoalFileRoot>;
        readonly projectDataDirectory?: string;
        readonly readProposal?: (runId: string, sequence: number) => Promise<ReviewedProposal | undefined> },
): Promise<{ readonly ok: true; readonly attachments?: readonly GoalTextAttachment[] }
    | { readonly ok: false; readonly error: BrowserTextAttachmentError }> {
    if (!attachments?.length) return { ok: true };
    if (attachments.length > MAX_COUNT) return { ok: false, error: "ATTACHMENT_TOO_LARGE" };
    if (attachments.length !== 1 && attachments.some(item => item.kind === "architecture-implementation")) {
        return { ok: false, error: "ATTACHMENT_INVALID" };
    }
    const snapshots: GoalTextAttachment[] = [];
    let remaining = MAX_BYTES;
    try {
        const scope = workspace && attachments.some(attachment => attachment.kind !== "upload")
            ? await resolveGoalFileScope(workspace.resolveRoot, workspace.goalId)
            : undefined;
        let graph: Awaited<ReturnType<typeof scanArchitectureEvidence>> | undefined;
        for (const item of attachments) {
            let name: string;
            let text: string;
            let architectureReference: string | undefined;
            let architectureImplementation: GoalTextAttachment["architectureImplementation"];
            if (item.kind === "architecture-implementation") {
                if (scope === undefined || workspace?.projectDataDirectory === undefined || workspace.readProposal === undefined) {
                    return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
                }
                const proposal = await workspace.readProposal(item.runId, item.sequence);
                if (!proposal?.implementationAllowed) return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
                graph ??= await scanArchitectureEvidence({ root: scope.root,
                    binding: architectureContextBinding(workspace.projectDataDirectory, scope.scope) });
                if (graph.contextRevision !== proposal.revision) return { ok: false, error: "ATTACHMENT_STALE" };
                architectureImplementation = { runId: item.runId, sequence: item.sequence, revision: proposal.revision };
                name = proposal.title;
                text = approvedArchitectureGroupingText(proposal);
            } else if (item.kind === "architecture") {
                if (scope === undefined || workspace?.projectDataDirectory === undefined) {
                    return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
                }
                const citation = decodeArchitectureCitation(item.reference);
                if (!citation) return { ok: false, error: "ATTACHMENT_INVALID" };
                graph ??= await scanArchitectureEvidence({ root: scope.root,
                    binding: architectureContextBinding(workspace.projectDataDirectory, scope.scope) });
                if (graph.contextRevision !== citation.revision) return { ok: false, error: "ATTACHMENT_STALE" };
                const summary = describeArchitectureTarget(graph, citation.target);
                if (!summary) return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
                name = summary.label;
                text = JSON.stringify(summary.facts, null, 2);
                architectureReference = item.reference;
            } else if (item.kind === "workspace-file") {
                if (scope === undefined) return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
                name = item.path;
                if (remaining === 0) return { ok: false, error: "ATTACHMENT_TOO_LARGE" };
                text = await readGoalText(scope.root, item.path, remaining);
                if (hash(text) !== item.digest) return { ok: false, error: "ATTACHMENT_STALE" };
            } else if (item.kind === "selection") {
                if (scope === undefined) return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
                checkRelativePath(item.path, false);
                if (!Number.isSafeInteger(item.startLine) || !Number.isSafeInteger(item.endLine)
                    || item.startLine < 1 || item.endLine < item.startLine) {
                    return { ok: false, error: "ATTACHMENT_INVALID" };
                }
                const selectionBytes = Buffer.from(item.text, "utf8");
                text = decodeGoalText(item.path, selectionBytes);
                if (text !== item.text) return { ok: false, error: "ATTACHMENT_INVALID" };
                name = `${item.path}:${item.startLine}–${item.endLine} (editor selection)`;
            } else {
                if (!item.name.trim() || /[/\\\p{Cc}]/u.test(item.name)) {
                    return { ok: false, error: "ATTACHMENT_INVALID" };
                }
                checkRelativePath(item.name, false);
                text = decodeGoalText(item.name, Buffer.from(item.text, "utf8"));
                if (text !== item.text) return { ok: false, error: "ATTACHMENT_INVALID" };
                name = item.name;
            }
            if (text.length === 0) return { ok: false, error: "ATTACHMENT_INVALID" };
            remaining -= Buffer.byteLength(text, "utf8");
            if (remaining < 0) return { ok: false, error: "ATTACHMENT_TOO_LARGE" };
            snapshots.push({ name, text, ...(architectureReference === undefined ? {} : { architectureReference }),
                ...(architectureImplementation === undefined ? {} : { architectureImplementation }) });
        }
        if (scope !== undefined && workspace !== undefined
            && (await resolveGoalFileScope(workspace.resolveRoot, workspace.goalId)).scope !== scope.scope) {
            return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
        }
        return isGoalTextAttachments(snapshots)
            ? { ok: true, attachments: snapshots }
            : { ok: false, error: "ATTACHMENT_INVALID" };
    } catch (error) {
        if (error instanceof GoalFileError) {
            if (error.code === "architecture_scan_changed") return { ok: false, error: "ATTACHMENT_STALE" };
            if (error.status === 413) return { ok: false, error: "ATTACHMENT_TOO_LARGE" };
            if (error.status === 400 || error.status === 415 || error.code === "file_access_denied") {
                return { ok: false, error: "ATTACHMENT_INVALID" };
            }
        }
        return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
    }
}
