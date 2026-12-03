import type { BrowserProjectOpenResult } from "../../../packages/browser/src/index";
import { SettingsConfigurationError, SettingsFileError } from "../../../packages/config/src/index";
import { LLMConfigurationError } from "../../../packages/llm-core/src/index";
import { LocalHost, ProjectClosingError } from "./local-host";
import { ProjectGoalUnreadableError, ProjectMainFolderRequiredError } from "./project-instance";

/**
 * 按登记项打开项目并映射为可映射状态码的稳定结果。
 *
 * @remarks
 * 打开本身由宿主完成，这里只把错误分类收敛到 `BrowserProjectOpenErrorCode`：项目没有主目录、
 * 目录无效、项目锁、仍在结算、Home 模型配置缺失、设置文件无效、需要读取的 Goal 快照不可读
 * 与其他启动失败。判定依据是错误类型与文件系统错误码，不匹配错误消息文本。
 *
 * @param host - 管理项目实例的本地宿主。
 * @param request - 登记项中的项目标识、项目名与当前主目录。
 * @returns 打开后的项目摘要，或可映射 HTTP 状态的失败原因。
 * @example
 * ```ts
 * const result = await openProjectForHttp(host, { projectId, name, mainFolderRoot });
 * ```
 */
export async function openProjectForHttp(
    host: LocalHost,
    request: {
        readonly projectId: string;
        readonly name: string;
        readonly mainFolderRoot: string | null;
    },
): Promise<BrowserProjectOpenResult> {
    try {
        const project = await host.openProject({
            projectId: request.projectId,
            mainFolderRoot: request.mainFolderRoot,
        });
        return {
            ok: true,
            project: {
                projectId: project.projectId,
                name: request.name,
                mainFolderRoot: project.workspaceRoot,
            },
        };
    } catch (error) {
        if (error instanceof ProjectMainFolderRequiredError) {
            return { ok: false, error: "project_main_folder_required" };
        }
        if (error instanceof LLMConfigurationError) {
            return { ok: false, error: "project_model_configuration_required" };
        }
        if (error instanceof ProjectClosingError) {
            return { ok: false, error: "project_closing" };
        }
        if (error instanceof ProjectGoalUnreadableError) {
            return { ok: false, error: "project_goal_unreadable", diagnosis: error.diagnosis };
        }
        if (error instanceof SettingsFileError || error instanceof SettingsConfigurationError) {
            return { ok: false, error: "project_settings_invalid" };
        }
        const code = error instanceof Error
            ? (error as NodeJS.ErrnoException).code
            : undefined;
        if (code === "ENOENT" || code === "ENOTDIR") {
            return { ok: false, error: "project_not_found" };
        }
        if (error instanceof Error && /locked/i.test(error.message)) {
            return { ok: false, error: "project_locked" };
        }
        return { ok: false, error: "project_open_failed" };
    }
}
