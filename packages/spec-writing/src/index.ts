import { readFileSync } from "node:fs";
import { checkPlanShape } from "./plan-check";

/**
 * 原生 Spec Mode 使用的固定上游 LazySpec 资产与草案约束。
 *
 * @remarks
 * 写作规则、模板与决策探针来自固定上游提交，随发行物一起提供；本模块只读取
 * 这些静态资产并组装 system message 片段，不调用模型、不读写 Goal 状态。
 *
 * @example
 * ```ts
 * const section = buildSpecWritingSection();
 * console.log(section.instructions.includes("system_submit_spec"));
 * ```
 */

/** 写作规则、模板与探针所固定的上游 LazySpec 提交。 */
export const SPEC_WRITING_UPSTREAM_COMMIT = "618cf1baccab7e7948cf1606a8080cd928816b42" as const;

/** 模型提交完整草案正文时使用的 system tool 身份。 */
export const SPEC_WRITING_SUBMIT_TOOL_ID = "system_submit_spec" as const;

/** 单份草案正文允许的最大 UTF-16 code unit 数。 */
export const SPEC_DRAFT_MAX_LENGTH = 64_000;

/** feature 名称允许的最大字符数。 */
export const SPEC_FEATURE_MAX_LENGTH = 100;

/** 固定上游 plan 校验器接受的 feature 名称格式。 */
const SPEC_FEATURE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

/**
 * 判断 feature 名称是否可以用于上游 plan 校验的目录名。
 *
 * @param feature - 模型提交的 feature 名称。
 * @returns 仅含 ASCII 字母、数字、点、下划线与连字符且长度受限时为 `true`。
 * @example
 * ```ts
 * isLegalSpecFeatureName("native-spec-mode"); // true
 * ```
 */
export function isLegalSpecFeatureName(feature: string): boolean {
    return feature.length > 0
        && feature.length <= SPEC_FEATURE_MAX_LENGTH
        && SPEC_FEATURE_NAME_PATTERN.test(feature);
}

/**
 * 校验 Spec Run 将要保存的提案正文。
 *
 * @remarks 使用固定版计划阶段的结构与关联规则，仅在内存中读取正文。
 * 诊断保留问题码并限制数量和长度，以便模型完整修订后重新提交。
 *
 * @param feature - 拟保存草案的逻辑名称。
 * @param content - 含 frontmatter 的完整 Markdown 正文。
 * @returns 通过时为空数组，其他情况按规则顺序返回诊断。
 * @example
 * ```ts
 * const issues = validateSpecPlanDraft("example", draft);
 * ```
 */
export function validateSpecPlanDraft(feature: string, content: string): readonly { code: string; message: string }[] {
    if (!isLegalSpecFeatureName(feature)) {
        return [{ code: "SPEC_FEATURE_INVALID", message: "Use ASCII letters, digits, dots, underscores, or hyphens in the feature name. Start with a letter or digit." }];
    }
    if (content.trim().length === 0 || content.length > SPEC_DRAFT_MAX_LENGTH) {
        return [{ code: "SPEC_CONTENT_INVALID", message: `The draft must contain 1 to ${SPEC_DRAFT_MAX_LENGTH} UTF-16 code units.` }];
    }
    return checkPlanShape(feature, content);
}

/**
 * Spec Run 的 system message 写作片段。
 *
 * @example
 * ```ts
 * const section: SpecWritingSystemSection = buildSpecWritingSection();
 * ```
 */
export interface SpecWritingSystemSection {
    /** 固定上游提交，便于核对写作规则来源。 */
    readonly upstreamCommit: typeof SPEC_WRITING_UPSTREAM_COMMIT;
    /** 直接装配进 system message 的完整写作规则、探针与模板。 */
    readonly instructions: string;
}

let cachedInstructions: string | undefined;

/**
 * 读取固定版本的上游写作资产。
 *
 * @returns 与上游提交一致的三份 Markdown 资产。
 * @throws 资产缺失或不可读时抛出原始文件错误。
 */
function readVendoredAssets(): {
    readonly probes: string;
    readonly prompt: string;
    readonly template: string;
} {
    return {
        probes: readFileSync(new URL("./assets/spec-probes.md", import.meta.url), "utf8").trim(),
        prompt: readFileSync(new URL("./assets/spec-prompt.md", import.meta.url), "utf8").trim(),
        template: readFileSync(new URL("./assets/spec-template.md", import.meta.url), "utf8").trim(),
    };
}

/**
 * 组装 Spec Run 的 system message 写作片段。
 *
 * @remarks
 * 片段包含本 Run 的写作环境约束以及固定上游版本的决策探针、写作规则和模板。
 * 结果在进程内缓存；它不读取 Goal、不选择工具，也不修改任何状态。
 *
 * @returns 可直接进入 system message 的稳定文本。
 * @throws 固定资产缺失或不可读时抛出原始文件错误。
 * @example
 * ```ts
 * const { instructions, upstreamCommit } = buildSpecWritingSection();
 * ```
 */
export function buildSpecWritingSection(): SpecWritingSystemSection {
    if (cachedInstructions === undefined) {
        const assets = readVendoredAssets();
        cachedInstructions = [
            "# Spec Writing Run",
            "",
            "This Run writes exactly one LazySpec `spec.md` draft. Work only from the current requirement and the Goal context you can read with the read-only tools declared for this Run. Do not modify the workspace, run commands, delegate work, or claim implementation results.",
            "",
            "## Clarification",
            "",
            "Ask the user only about gaps that would change scope, acceptance criteria, architecture, or a material implementation choice. Use `ask_user` with one to three focused questions and mark the recommended option. If the requirement and the known Goal context already determine those decisions, do not ask; write the draft directly. A user answer clarifies the specification; it does not authorize any other action.",
            "",
            "## Draft",
            "",
            "- Write the complete file in Chinese, including YAML frontmatter and every required section in the fixed order.",
            "- `feature` must match the submitted feature name and use only ASCII letters, digits, dots, underscores, or hyphens, up to 100 characters.",
            "- `status` must be `proposed`, `risk` must be `low`, `medium`, or `high`, and `created_at` must be a YYYY-MM-DD date. Use `delivered_at: null`, `supersedes: []`, and `superseded_by: null`.",
            "- Keep the document self-contained: exactly one Mermaid structure diagram, stable S and R IDs, inline verification for every acceptance row, one row per decision and risk, and numbered tasks covering every acceptance row.",
            "- Respect the upstream size budgets: at most 2 goal lines, 24 diagram lines, 12 acceptance rows, 5 decisions, 3 risk rows, 12 tasks, and 5 execution-record lines.",
            "- Do not create or reference any other file, path, or artifact.",
            "",
            "## Submission",
            "",
            "- Submit the complete draft body, including frontmatter, by calling `system_submit_spec` with `feature` and `content`.",
            "- Runtime validates the body with the fixed upstream plan checker. If it returns violations, correct those issues and submit again.",
            "- A successful submission saves `spec.md` for this Run and ends the Run. No completion or plan-update tool is available here.",
            "",
            `## Fixed upstream LazySpec assets (commit ${SPEC_WRITING_UPSTREAM_COMMIT})`,
            "",
            "### Structured probing",
            "",
            assets.probes,
            "",
            "### Writing rules",
            "",
            assets.prompt,
            "",
            "### Template",
            "",
            assets.template,
        ].join("\n");
    }
    return {
        upstreamCommit: SPEC_WRITING_UPSTREAM_COMMIT,
        instructions: cachedInstructions,
    };
}
