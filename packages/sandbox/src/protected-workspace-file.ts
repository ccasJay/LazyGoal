/** 文件编辑器恢复数据的固定目录名。 */
export const WORKSPACE_FILE_RECOVERY_DIRECTORY = ".lazygoal-file-recovery";

const deniedNames = new Set([
    ".git", ".lazygoal", ".ssh", ".aws", ".gnupg", ".kube", ".docker", ".azure",
    ".netrc", "_netrc", ".npmrc", ".pypirc", ".git-credentials", ".gitconfig", ".envrc",
    ".bash_history", ".zsh_history", "credentials", "credentials.json", "credentials.toml",
    "application_default_credentials.json", "access_tokens.db", "credentials.db", "kubeconfig", ".terraform", ".secrets", ".authinfo", ".pgpass",
    "client_secret.json", "secrets.json", "auth.json", "keychain-db", ".ds_store", WORKSPACE_FILE_RECOVERY_DIRECTORY,
]);

function protectedFileName(name: string): boolean {
    return deniedNames.has(name) || name.startsWith(".lazygoal-editor-") || /^\.env(?:$|[.-])/.test(name)
        || /^id_(?:rsa|dsa|ecdsa|ed25519)(?:$|[._-])/.test(name)
        || /\.(?:pem|key|p12|pfx|ppk|kdbx|jks|keystore|keychain(?:-db)?)$/.test(name)
        || /^(?:service[_-]account|client[_-]secret)[._-].*\.json$/.test(name);
}

/** 任一级路径都不得命中已知的内部状态、凭据文件或凭据目录。 */
export function protectedFilePath(value: string): boolean {
    const canonical = value.toLowerCase().normalize("NFKC");
    return canonical.split("/").some(protectedFileName)
        || /(?:^|\/)\.config\/(?:gh|glab-cli|gcloud|op|rclone)(?:\/|$)/.test(canonical);
}

/** 验证无控制符、绝对路径、空段或父级跳转的相对路径；空串仅在允许根目录时合法。 */
export function validRelativePath(value: string, allowRoot: boolean): boolean {
    if (value === "") return allowRoot;
    return Buffer.byteLength(value) <= 4096 && !/[\\:\x00-\x1f\x7f]/u.test(value)
        && value.split("/").every(part => part !== "" && part !== "." && part !== ".." && Buffer.byteLength(part) <= 255);
}

/** 对完整字节序列解码；二进制、非法 UTF-8 与不支持的控制字符不作为文本返回。 */
export function decodeWorkspaceUtf8(bytes: Uint8Array): string | undefined {
    let text: string;
    try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { return undefined; }
    if (/[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]/u.test(text) || /^(?:%PDF-|GIF8[79]a)/.test(text)) return undefined;
    return text;
}

/** 不把以普通文本文件名存放的私钥块当成源码。 */
export function containsPrivateKeyText(text: string): boolean {
    return /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/.test(text);
}
