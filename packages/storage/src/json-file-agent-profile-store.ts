import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";

import type { AgentProfile } from "../../runtime/src/index";
import { AgentProfileConfigurationError } from "./agent-profile-file";
import { agentProfileFileBinding } from "./generated/agent-profile-file-binding";

/** 工作区固定旧定义文件的只读兼容入口，不扫描目录。 */
export class JsonFileAgentProfileStore {
    /** @param directory - 兼容的全局 Agent 配置目录。 */
    constructor(private readonly directory: string) {}

    /**
     * 只读取 `default.json` 或用于显式角色提升的 `supervisor.json`。
     *
     * @param profileId - 固定兼容文件身份，不能用来选择其他 Agent。
     * @returns 原始提示、指令与工具 ID；缺少指定文件时返回 `undefined`。
     * @throws AgentProfileConfigurationError 文件身份、结构或读取不安全；不回退到更广能力。
     * @example
     * ```ts
     * const profile = await store.load("default");
     * ```
     */
    async load(profileId: "default" | "supervisor"): Promise<AgentProfile | undefined> {
        if (profileId !== "default" && profileId !== "supervisor") {
            throw new AgentProfileConfigurationError("<unsupported>", this.directory, "Only default and supervisor are supported");
        }
        const filePath = join(this.directory, `${profileId}.json`);
        let text: string;

        try {
            const file = await open(filePath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
            try {
                if (!(await file.stat()).isFile()) {
                    throw new AgentProfileConfigurationError(profileId, filePath, "Expected a regular file");
                }
                text = await file.readFile("utf8");
            } finally {
                await file.close();
            }
        } catch (error: unknown) {
            if (error instanceof AgentProfileConfigurationError) throw error;
            if (isNodeError(error) && error.code === "ENOENT") {
                return undefined;
            }

            throw new AgentProfileConfigurationError(
                profileId,
                filePath,
                "Profile 文件无法读取",
                { cause: error },
            );
        }

        let parsed: unknown;

        try {
            parsed = JSON.parse(text) as unknown;
        } catch {
            throw new AgentProfileConfigurationError(
                profileId,
                filePath,
                "Profile 文件不是合法 JSON",
            );
        }

        const result = agentProfileFileBinding.read(parsed, "reject");

        if (!result.ok) {
            throw new AgentProfileConfigurationError(
                profileId,
                filePath,
                "Profile 文件不符合 Schema",
                {
                    issues: result.issues,
                    truncated: result.truncated,
                },
            );
        }

        if (result.data.id !== profileId) {
            throw new AgentProfileConfigurationError(
                profileId,
                filePath,
                `文件内 id 必须为 "${profileId}"`,
            );
        }

        return {
            id: result.data.id,
            name: result.data.name,
            description: result.data.description,
            systemPrompt: result.data.systemPrompt,
            instructions: [...result.data.instructions],
            toolIds: [...result.data.toolIds],
        };
    }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
    return error instanceof Error && "code" in error;
}
