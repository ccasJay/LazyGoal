import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import {
    SpecDraftConflictError,
    type PublishedSpecDraft,
    type RunSpecStore,
} from "../../runtime/src/index";
import { runSpecPath } from "./goal-workspace-layout";
import { createTextFileWithoutOverwrite } from "./json-file-write";

function digestOf(content: Uint8Array): string {
    return `sha256:${createHash("sha256").update(content).digest("hex")}`;
}

/** 已提交草案无法按记录读取时抛出的稳定错误。 */
export class RunSpecFileReadError extends Error {
    constructor(message: string, options?: { readonly cause?: unknown }) {
        super(message, options);
        this.name = "RunSpecFileReadError";
    }
}

/**
 * 按 Goal/Run 物理布局保存与读取 Spec Mode 草案。
 *
 * @remarks
 * 发布复用共享的不覆盖文本写入原语：目标已存在时只接受内容完全一致的认领，
 * 内容不一致时保留原文件并抛出 {@link SpecDraftConflictError}。读取必须先核对
 * 记录中的摘要，不能把损坏或未提交的文件当作可查看草案。
 *
 * @example
 * ```ts
 * const store = new JsonFileRunSpecStore("/workspace/goals");
 * const published = await store.publish({ goalId: "goal-1", runId: "run-1", feature: "demo", content });
 * ```
 */
export class JsonFileRunSpecStore implements RunSpecStore {
    private readonly goalsRoot: string;

    /** @param goalsRoot - 工作区 Goal 存储根目录。 */
    constructor(goalsRoot: string) {
        this.goalsRoot = goalsRoot;
    }

    /**
     * 以不覆盖方式发布当前 Run 的草案。
     *
     * @param input - Goal/Run 身份、feature 与完整正文。
     * @returns 已落盘内容的摘要与字节数。
     * @throws SpecDraftConflictError 目标已存在且内容不一致时抛出。
     */
    async publish(input: {
        readonly goalId: string;
        readonly runId: string;
        readonly feature: string;
        readonly content: string;
    }): Promise<PublishedSpecDraft> {
        const content = Buffer.from(input.content, "utf8");
        const outcome = await createTextFileWithoutOverwrite({
            targetPath: runSpecPath(this.goalsRoot, input.goalId, input.runId),
            content: input.content,
        });
        if (outcome === "conflict") {
            throw new SpecDraftConflictError(
                `A spec draft already exists for Run "${input.runId}" with different content`,
            );
        }
        return { digest: digestOf(content), bytes: content.byteLength };
    }

    /**
     * 读取并核对一份已提交草案。
     *
     * @param input - Goal/Run 身份与记录中的摘要。
     * @returns 完整正文。
     * @throws RunSpecFileReadError 文件缺失、不可读或摘要不一致时抛出。
     */
    async read(input: {
        readonly goalId: string;
        readonly runId: string;
        readonly digest: string;
    }): Promise<string> {
        const target = runSpecPath(this.goalsRoot, input.goalId, input.runId);
        let content: Buffer;
        try {
            content = await readFile(target);
        } catch (error) {
            throw new RunSpecFileReadError("The saved spec draft could not be read", { cause: error });
        }
        if (digestOf(content) !== input.digest) {
            throw new RunSpecFileReadError("The saved spec draft does not match its recorded digest");
        }
        return content.toString("utf8");
    }
}
