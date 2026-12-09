import type { BrowserArchitectureFile } from "../../../web-contracts/src/index";

/** 在扫描已确认的同一文件内绑定唯一声明；重载、同名且不能区分的成员与非函数不签发凭据。 */
export function attachFunctionAnchors(
    file: BrowserArchitectureFile,
    sign: (identity: string, line: number) => string | undefined,
): BrowserArchitectureFile {
    const key = (kind: string, owner: string, name: string) => JSON.stringify([kind, owner, name]);
    const counts = new Map<string, number>();
    const record = (identity: string) => counts.set(identity, (counts.get(identity) ?? 0) + 1);
    const signatures = new Map<string, number>();
    for (const declaration of file.members?.declarations ?? []) {
        if (declaration.kind === "function") record(key("function", "", declaration.name));
        if (declaration.kind === "class") {
            signatures.set(declaration.name, (signatures.get(declaration.name) ?? 0) + 1);
            for (const member of declaration.members ?? []) record(key(member.kind, declaration.name, member.name));
        }
    }
    for (const member of file.publicFunctions ?? []) record(key("rust-function", "", member.name));
    const anchor = (identity: string, line: number) => {
        const token = counts.get(identity) === 1 ? sign(identity, line) : undefined;
        return token === undefined ? {} : { sourceAnchor: token };
    };
    return {
        ...file,
        ...(file.publicFunctions === undefined ? {} : { publicFunctions: file.publicFunctions.map(fn =>
            ({ ...fn, ...anchor(key("rust-function", "", fn.name), fn.line) })) }),
        ...(file.members === undefined ? {} : { members: {
            ...file.members,
            declarations: file.members.declarations.map(declaration => ({
                ...declaration,
                ...(declaration.kind === "function" ? anchor(key("function", "", declaration.name), declaration.line) : {}),
                ...(declaration.members === undefined || signatures.get(declaration.name) !== 1 ? {} : {
                    members: declaration.members.map(member =>
                        ({ ...member, ...anchor(key(member.kind, declaration.name, member.name), member.line) })),
                }),
            })),
        } }),
    };
}
