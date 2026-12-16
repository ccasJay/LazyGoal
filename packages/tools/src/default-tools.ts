import { SearchCodeTool, SEARCH_CODE_TOOL_ID } from "./search-code";
import { ProposeArchitectureTool, PROPOSE_ARCHITECTURE_TOOL_ID, type ProposeArchitecture } from "./propose-architecture";
import { ReadArchitectureTool, READ_ARCHITECTURE_TOOL_ID, type ReadArchitecture } from "./read-architecture";
import type { BeginFileChange } from "./internal/file-change";
import { LOAD_SKILL_TOOL_ID, LoadSkillTool, type LoadSkillInput } from "./load-skill";
import type { ProcessSessionStore } from "../../runtime/src/index";
import type { AdditionalWorkspaceRoots } from "../../sandbox/src/index";
import {
    createToolRegistration,
    type ToolRegistration,
} from "../../tool-core/src/index";
import { ApplyPatchTool, APPLY_PATCH_TOOL_ID } from "./apply-patch";
import { BashTool, BASH_TOOL_ID } from "./bash";
import { EditFileTool, EDIT_FILE_TOOL_ID } from "./edit-file";
import { createExecuteProgramRegistration, EXECUTE_PROGRAM_TOOL_ID } from "./execute-program";
import { FindFilesTool, FIND_FILES_TOOL_ID } from "./find-files";
import { ListDirectoryTool, LIST_DIRECTORY_TOOL_ID } from "./list-directory";
import { ProcessManager } from "../../process-runtime/src/index";
import {
    ProcessReadTool,
    PROCESS_READ_TOOL_ID,
    ProcessStartTool,
    PROCESS_START_TOOL_ID,
    ProcessStopTool,
    PROCESS_STOP_TOOL_ID,
} from "./process-tools";
import {
    GitStatusTool,
    GIT_STATUS_TOOL_ID,
    GitDiffTool,
    GIT_DIFF_TOOL_ID,
    GitLogTool,
    GIT_LOG_TOOL_ID,
    GitShowTool,
    GIT_SHOW_TOOL_ID,
    GitBranchListTool,
    GIT_BRANCH_LIST_TOOL_ID,
    GitWorktreeListTool,
    GIT_WORKTREE_LIST_TOOL_ID,
} from "./git-read-tools";
import {
    GitAddTool,
    GIT_ADD_TOOL_ID,
    GitCommitTool,
    GIT_COMMIT_TOOL_ID,
    GitBranchCreateTool,
    GIT_BRANCH_CREATE_TOOL_ID,
    GitBranchSwitchTool,
    GIT_BRANCH_SWITCH_TOOL_ID,
} from "./git-write-tools";
import {
    GitWorktreeAddTool,
    GIT_WORKTREE_ADD_TOOL_ID,
    GitWorktreeRemoveTool,
    GIT_WORKTREE_REMOVE_TOOL_ID,
} from "./git-worktree-tools";
import { ReadFileTool, READ_FILE_TOOL_ID } from "./read-file";
import { WebFetchTool, WEB_FETCH_TOOL_ID } from "./web-fetch";
import { WebSearchTool, WEB_SEARCH_TOOL_ID } from "./web-search";
import { WriteFileTool, WRITE_FILE_TOOL_ID } from "./write-file";

/**
 * LazyGoal 默认工具 ID 列表。
 *
 * @remarks
 * 供 Default Agent Profile 与 Composition Root 初始化共用，确保两者的默认工具集合严格同源。
 * 显式与冻结 Profile 保持用户声明，不被自动扩大。
 *
 * @example
 * ```ts
 * const isDefault = DEFAULT_TOOL_IDS.includes("read_file");
 * ```
 */
export const DEFAULT_TOOL_IDS: readonly string[] = Object.freeze([
    LOAD_SKILL_TOOL_ID,
    LIST_DIRECTORY_TOOL_ID,
    FIND_FILES_TOOL_ID,
    SEARCH_CODE_TOOL_ID,
    READ_ARCHITECTURE_TOOL_ID,
    PROPOSE_ARCHITECTURE_TOOL_ID,
    READ_FILE_TOOL_ID,
    WRITE_FILE_TOOL_ID,
    EDIT_FILE_TOOL_ID,
    APPLY_PATCH_TOOL_ID,
    WEB_SEARCH_TOOL_ID,
    WEB_FETCH_TOOL_ID,
    BASH_TOOL_ID,
    PROCESS_START_TOOL_ID,
    PROCESS_READ_TOOL_ID,
    PROCESS_STOP_TOOL_ID,
    GIT_STATUS_TOOL_ID,
    GIT_DIFF_TOOL_ID,
    GIT_LOG_TOOL_ID,
    GIT_SHOW_TOOL_ID,
    GIT_BRANCH_LIST_TOOL_ID,
    GIT_WORKTREE_LIST_TOOL_ID,
    GIT_ADD_TOOL_ID,
    GIT_COMMIT_TOOL_ID,
    GIT_BRANCH_CREATE_TOOL_ID,
    GIT_BRANCH_SWITCH_TOOL_ID,
    GIT_WORKTREE_ADD_TOOL_ID,
    GIT_WORKTREE_REMOVE_TOOL_ID,
    EXECUTE_PROGRAM_TOOL_ID,
]);

/**
 * 创建默认工具集时的可选运行时依赖。
 *
 * @remarks
 * `additionalRoots` 会透传给每个绑定工作区根目录的工具：文件类工具把它并入沙箱
 * 越界判定，Bash 与长进程工具把它并入 Seatbelt 读写范围、`.git` 保护范围和已核准
 * 计划的根目录匹配。它只扩大合法路径集合，不改变权限与审批裁决。
 *
 * @example
 * ```ts
 * const registrations = createDefaultToolRegistrations("/workspace", {
 *     additionalRoots: ["/workspace-shared"],
 * });
 * ```
 */
export interface DefaultToolOptions extends AdditionalWorkspaceRoots {
    /** 宿主提供的写前与写后核验入口，仅传入三个文件写入工具。 */
    readonly beginFileChange?: BeginFileChange | undefined;
    /** 按当前 Goal 的授权目录重新验证 Skill 身份，不提供模型指定路径的能力。 */
    /** 当前执行身份的工作区架构查询；不装配时工具明确报告不可用。 */
    readonly readArchitecture?: ReadArchitecture;
    readonly proposeArchitecture?: ProposeArchitecture;
    readonly skillAvailable?: (goalId: string, selection: LoadSkillInput) => Promise<boolean>;
    /** 长进程生命周期管理器。 */
    readonly processManager?: ProcessManager;
    /** 进程持久化存储。 */
    readonly processSessionStore?: ProcessSessionStore;
}

/**
 * 构造默认工具集绑定的注册项列表。
 *
 * @remarks
 * 为指定的 `workspaceRoot` 实例化所有默认工具并封装为 `ToolRegistration`。
 *
 * @param workspaceRoot - 当前工作区主根目录。
 * @param options - 可选的长进程管理器、持久化存储、附加工作区根目录与文件写入核验入口。
 * @returns 包含默认工具绑定的 ToolRegistration 数组。
 * @throws workspaceRoot 为空字符串，或附加根目录不是绝对路径时抛出 Error。
 *
 * @example
 * ```ts
 * const registrations = createDefaultToolRegistrations("/path/to/project");
 * const registry = new InMemoryToolRegistry(registrations);
 * ```
 */
export function createDefaultToolRegistrations(
    workspaceRoot: string,
    options?: DefaultToolOptions,
): ToolRegistration[] {
    const workspaceOptions: AdditionalWorkspaceRoots = {
        additionalRoots: options?.additionalRoots,
    };

    const writeOptions = { ...workspaceOptions, beginFileChange: options?.beginFileChange };
    const registrations: ToolRegistration[] = [
        createToolRegistration(new LoadSkillTool(options?.skillAvailable)),
        createToolRegistration(new ListDirectoryTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new FindFilesTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new SearchCodeTool(workspaceRoot)),
        createToolRegistration(new ReadArchitectureTool(options?.readArchitecture)),
        createToolRegistration(new ProposeArchitectureTool(options?.proposeArchitecture)),
        createToolRegistration(new ReadFileTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new WriteFileTool(workspaceRoot, writeOptions)),
        createToolRegistration(new EditFileTool(workspaceRoot, writeOptions)),
        createToolRegistration(new ApplyPatchTool(workspaceRoot, writeOptions)),
        createToolRegistration(new WebSearchTool()),
        createToolRegistration(new WebFetchTool()),
        createToolRegistration(new BashTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitStatusTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitDiffTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitLogTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitShowTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitBranchListTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitWorktreeListTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitAddTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitCommitTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitBranchCreateTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitBranchSwitchTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitWorktreeAddTool(workspaceRoot, workspaceOptions)),
        createToolRegistration(new GitWorktreeRemoveTool(workspaceRoot, workspaceOptions)),
    ];

    if (options?.processManager !== undefined && options?.processSessionStore !== undefined) {
        registrations.push(
            createToolRegistration(new ProcessStartTool(workspaceRoot, options.processManager, workspaceOptions)),
            createToolRegistration(new ProcessReadTool(options.processManager, options.processSessionStore)),
            createToolRegistration(new ProcessStopTool(options.processManager, options.processSessionStore)),
        );
    }

    registrations.push(createExecuteProgramRegistration());
    return registrations;
}
