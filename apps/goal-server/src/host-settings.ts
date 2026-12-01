import {
    resolveLazyGoalHomePaths,
    SettingsFileConflictError,
    SettingsFileError,
    updateSettingsFile,
    type SettingsDiagnostic,
    type SettingsEdit,
    type SettingsFileVersion,
} from "../../../packages/config/src/index";

/**
 * 按读取版本修改宿主设置文件的请求。
 *
 * @example
 * ```ts
 * const request: HostSettingsWriteRequest = {
 *     expected: snapshot.version,
 *     edits: [{ path: ["context", "epochLimitTokens"], value: 96000 }],
 * };
 * ```
 */
export interface HostSettingsWriteRequest {
    /** 编辑基于的设置文件版本。 */
    readonly expected: SettingsFileVersion;
    /** 应用于该版本的路径编辑。 */
    readonly edits: readonly SettingsEdit[];
}

/** 设置原子写入后的版本，或保持磁盘设置原样的冲突或校验失败。 */
export type HostSettingsWriteResult =
    | { readonly ok: true; readonly version: SettingsFileVersion }
    | { readonly ok: false; readonly error: "settings_conflict" }
    | {
        readonly ok: false;
        readonly error: "settings_invalid";
        readonly diagnostics: readonly SettingsDiagnostic[];
    };

/** @internal 管理单个宿主受理的 Home 设置写入。 */
export class HostSettings {
    private readonly file: string;
    private readonly pending = new Set<Promise<HostSettingsWriteResult>>();
    private closed = false;

    constructor(env: NodeJS.ProcessEnv, private readonly allowCreation = false) {
        this.file = resolveLazyGoalHomePaths(env).settingsFile;
    }

    async write(request: HostSettingsWriteRequest): Promise<HostSettingsWriteResult> {
        if (this.closed) throw new Error("Host settings are closed");
        const pending = updateSettingsFile(this.file, request.expected, request.edits, this.allowCreation).then(
            (version): HostSettingsWriteResult => ({ ok: true, version }),
            (error: unknown): HostSettingsWriteResult => {
                if (error instanceof SettingsFileConflictError) return { ok: false, error: "settings_conflict" };
                if (error instanceof SettingsFileError) {
                    return { ok: false, error: "settings_invalid", diagnostics: error.diagnostics };
                }
                throw error;
            },
        );
        this.pending.add(pending);
        try {
            return await pending;
        } finally {
            this.pending.delete(pending);
        }
    }

    async close(): Promise<void> {
        this.closed = true;
        await Promise.allSettled(this.pending);
    }
}
