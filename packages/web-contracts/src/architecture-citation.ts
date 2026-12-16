/** 窗口选中的架构节点或有向连接。标识只用于定位，不能授予文件权限。 */
export type ArchitectureTarget =
    | { readonly kind: "node"; readonly id: string }
    | { readonly kind: "edge"; readonly from: string; readonly to: string };

/**
 * 聊天可恢复的架构引用。版本绑定项目、Goal、物理执行根与扫描证据；范围只用于回到图层。
 * @example
 * const citation: ArchitectureCitation = { revision: "a".repeat(64), scope: "packages", target: { kind: "node", id: "packages/runtime" } };
 */
export interface ArchitectureCitation {
    /** 已显示的架构证据版本。 */
    readonly revision: string;
    /** 展开时所在的图层标识；工作区层为 null。 */
    readonly scope: string | null;
    /** 要在图中定位的真实节点或连接。 */
    readonly target: ArchitectureTarget;
}

/** 传输引用的最大字符数；引用不包含源码、路径凭据或宿主绝对路径。 */
export const MAX_ARCHITECTURE_CITATION_LENGTH = 2048;

/** 编码选中的目标与当前图版本，不签发任何权限。 */
export function encodeArchitectureCitation({ revision, scope, target }: ArchitectureCitation): string {
    return JSON.stringify([revision, scope, target.kind === "node" ? [target.id] : [target.from, target.to]]);
}

/** 在浏览器或服务端边界解析引用；无效、超限或含不安全路径的引用不可用。 */
export function decodeArchitectureCitation(reference: string): ArchitectureCitation | undefined {
    if (reference.length > MAX_ARCHITECTURE_CITATION_LENGTH) return undefined;
    let data: unknown;
    try { data = JSON.parse(reference); } catch { return undefined; }
    if (!Array.isArray(data) || data.length !== 3) return undefined;
    const [revision, scope, ids] = data;
    if (typeof revision !== "string" || !/^[a-f0-9]{64}$/u.test(revision)
        || (scope !== null && !validId(scope))
        || !Array.isArray(ids) || ids.length < 1 || ids.length > 2 || !ids.every(validId)) return undefined;
    const [from, to] = ids as [string, string?];
    if (from === to) return undefined;
    return { revision, scope, target: to === undefined ? { kind: "node", id: from } : { kind: "edge", from, to } };
}

function validId(value: unknown): value is string {
    return typeof value === "string" && value.length <= 512 && !/[\\\p{Cc}]/u.test(value)
        && value.split("/").every(part => part.length > 0 && part !== "." && part !== "..")
        && !/^[A-Za-z]:/u.test(value);
}
