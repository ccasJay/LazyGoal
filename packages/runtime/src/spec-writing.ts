import type { RunSpecArtifact } from "./domain";

/**
 * 原生 Spec Mode 的宿主校验与草案存储边界。
 *
 * @remarks
 * Runtime 只依赖这些 Port 的契约，不启动解释器、不读取文件，也不决定物理路径。
 * 校验器固定上游 plan 规则；发布必须以不覆盖方式写入当前 Run 的 `spec.md`。
 *
 * @example
 * ```ts
 * const checker: SpecDraftChecker = { assertAvailable: async () => {}, validate: async () => ({ ok: true }) };
 * ```
 */

/** 固定上游 plan 校验返回的一条有界问题。 */
export interface SpecDraftIssue {
    /** 稳定问题代码，例如 `SPEC-105`。 */
    readonly code: string;
    /** 有界的人类可读说明；不包含草案正文。 */
    readonly message: string;
}

/**
 * 一份草案的校验结果。
 *
 * @remarks
 * `ok: false` 表示正文违反固定规则，模型应修正后重试；基础设施不可用使用
 * {@link SpecDraftUnavailableError} 表达，不能伪装成正文问题。
 *
 * @example
 * ```ts
 * const result: SpecDraftValidation = { ok: false, issues: [{ code: "SPEC-105", message: "缺少章节" }] };
 * ```
 */
export type SpecDraftValidation =
    | { readonly ok: true }
    | { readonly ok: false; readonly issues: readonly SpecDraftIssue[] };

/**
 * 宿主提供的固定上游草案校验器。
 *
 * @remarks
 * 实现必须校验 feature 是否可安全用于逻辑目录名，并在启动前检查解释器与校验器。
 * `validate` 只读取提交的正文，不写入工作区。
 *
 * @example
 * ```ts
 * const result = await checker.validate({ feature: "native-spec-mode", content });
 * ```
 */
export interface SpecDraftChecker {
    /**
     * 检查解释器与固定上游校验器是否可用。
     *
     * @throws SpecDraftUnavailableError 依赖缺失或版本不可用时抛出。
     */
    assertAvailable(): Promise<void>;

    /**
     * 按固定上游 plan 规则校验完整草案正文。
     *
     * @param input - 合法 feature 名称与完整 `spec.md` 正文。
     * @returns 通过或不含正文的问题列表。
     * @throws SpecDraftUnavailableError 校验依赖不可用时抛出。
     */
    validate(input: {
        readonly feature: string;
        readonly content: string;
    }): Promise<SpecDraftValidation>;
}

/** 一份已发布草案的物理事实。 */
export interface PublishedSpecDraft {
    /** 实际写入内容的 `sha256:<64 hex>` 摘要。 */
    readonly digest: string;
    /** 实际写入的 UTF-8 字节数。 */
    readonly bytes: number;
}

/**
 * 当前 Run 草案的原子发布与只读读取边界。
 *
 * @remarks
 * 发布必须是 no-overwrite：目标已存在且内容一致时返回既有事实，内容不一致时
 * 保留原文件并抛出 {@link SpecDraftConflictError}。读取必须校验摘要后再返回。
 *
 * @example
 * ```ts
 * const published = await store.publish({ goalId, runId, feature, content });
 * ```
 */
export interface RunSpecStore {
    /**
     * 以不覆盖方式发布当前 Run 的草案。
     *
     * @param input - Goal/Run 身份、feature 与完整正文。
     * @returns 已落盘内容的摘要与字节数。
     * @throws SpecDraftConflictError 目标已存在且内容不一致时抛出。
     */
    publish(input: {
        readonly goalId: string;
        readonly runId: string;
        readonly feature: string;
        readonly content: string;
    }): Promise<PublishedSpecDraft>;

    /**
     * 读取已提交草案正文。
     *
     * @param input - Goal/Run 身份与提交记录中的摘要。
     * @returns 完整正文；文件缺失或摘要不匹配时抛出。
     */
    read(input: {
        readonly goalId: string;
        readonly runId: string;
        readonly digest: string;
    }): Promise<string>;
}

/** 解释器或固定上游校验器不可用。 */
export class SpecDraftUnavailableError extends Error {
    constructor(message: string, options?: { readonly cause?: unknown }) {
        super(message, options);
        this.name = "SpecDraftUnavailableError";
    }
}

/** 目标草案已存在且与已记录内容不一致。 */
export class SpecDraftConflictError extends Error {
    constructor(message: string, options?: { readonly cause?: unknown }) {
        super(message, options);
        this.name = "SpecDraftConflictError";
    }
}

/** 供宿主构造 Run 产物引用时复用的类型导出。 */
export type { RunSpecArtifact };
