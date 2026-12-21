import type { AdditionalWorkspaceRoots } from "../../../sandbox/src/index";
import type { FileChangeRef, ToolExecutionRequest } from "../../../tool-core/src/index";

/**
 * 在真实写入前采集执行目录中的旧版本，并返回写入成功后复核新版本的回调。
 *
 * @remarks
 * 身份只来自受信任的执行上下文。expectedBeforeHash 省略时表示覆盖写入，没有预读版本；
 * 为 null 时表示预期创建；after 为 null 表示删除。两次读取和持久化都由宿主限制范围。
 * 宿主拒绝、版本不符或采集失败时不产生引用，不改变工具的写入和结算。
 *
 * @example
 * ```ts
 * const finish = await begin({ goalId, runId, actionId, path, after: newText });
 * await writeFile(path, newText);
 * const ref = await finish?.();
 * ```
 */
export type BeginFileChange = (input: {
    readonly goalId: string;
    readonly runId: string;
    readonly actionId: string;
    readonly path: string;
    readonly expectedBeforeHash?: string | null;
    readonly after: string | null;
}) => Promise<(() => Promise<FileChangeRef | undefined>) | undefined>;

/** 文件工具使用相同的沙箱边界；可选采集入口不授予文件访问权。 */
export type FileWriteOptions = AdditionalWorkspaceRoots & {
    readonly beginFileChange?: BeginFileChange | undefined;
};

/** 采集不可用不改变写入结果，尤其不能将已落盘的写入变成可重试的工具失败。 */
export async function beginWrite(
    begin: BeginFileChange | undefined,
    { actionId, context }: ToolExecutionRequest<unknown>,
    path: string,
    after: string | null,
    expectedBeforeHash?: string | null,
): Promise<(() => Promise<void>) | undefined> {
    const record = context?.recordFileChange;
    const markUnavailable = context?.recordFileChangeUnavailable;
    if (!begin || !context || !record) return;
    try {
        const finish = await begin({
            goalId: context.goalId, runId: context.runId, actionId, path, after,
            ...(expectedBeforeHash === undefined ? {} : { expectedBeforeHash }),
        });
        if (!finish) {
            markUnavailable?.();
            return;
        }
        return async () => {
            try {
                const ref = await finish();
                if (ref) record(ref);
                else markUnavailable?.();
            } catch {
                // 已写入，但没有可核验的新版本。
                markUnavailable?.();
            }
        };
    } catch {
        markUnavailable?.();
        return;
    }
}
