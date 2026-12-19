import { accessSync, constants, closeSync, fchmodSync, fchownSync, fstatSync, fsyncSync, lstatSync, openSync,
    readFileSync, readSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// 独立进程的 cwd 固定到经父进程验证的节点。所有用户文件操作只使用单一叶名。
const MAX_BYTES = 256 * 1024;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const stamp = stats => [stats.dev, stats.ino, stats.size, stats.mtimeNs, stats.ctimeNs, stats.mode, stats.uid, stats.gid].map(String);
const same = (expected, stats) => expected[0] === String(stats.dev) && expected[1] === String(stats.ino);
const equalStamp = (expected, stats) => stats.isFile() && stats.nlink === 1n && stamp(stats).every((value, i) => value === expected[i]);

function verifyDirectories(request) {
    const info = { bigint: true };
    const root = lstatSync(request.root.path, info);
    const parent = lstatSync(request.parent.path, info);
    return root.isDirectory() && parent.isDirectory() && same(request.root.node, root) && same(request.parent.node, parent)
        && same(request.parent.node, lstatSync(".", info)) && realpathSync(request.root.path) === request.root.path
        && realpathSync(request.parent.path) === request.parent.path && (request.parent.path === request.root.path
            || request.parent.path.startsWith(request.root.path.endsWith("/") ? request.root.path : request.root.path + "/"));
}

function boundedBytes(fd) {
    const data = Buffer.alloc(MAX_BYTES + 1);
    let size = 0;
    while (size < data.length) {
        const n = readSync(fd, data, size, data.length - size, size);
        if (!n) break;
        size += n;
    }
    return data.subarray(0, size);
}

function ordinaryPermissions(leaf) {
    // `ls -ld` 不跟随最终符号链接。ACL/安全标签等标记不能通过普通 chmod 保留。
    const mode = execFileSync("/bin/ls", ["-ld", `./${leaf}`], { encoding: "utf8", env: { LC_ALL: "C" }, maxBuffer: 2048 });
    return /^-[rwxstST-]{9}\s/u.test(mode);
}

const macMetadataHelper = fileURLToPath(new URL("./bin/goal-file-metadata", import.meta.url));

function supportedMetadata(leaf, operation, original, staged) {
    if (process.platform === "darwin") {
        const descriptors = ["ignore", "ignore", "ignore", original];
        if (staged !== undefined) descriptors.push(staged);
        const result = spawnSync(macMetadataHelper, [operation], {
            env: {}, stdio: descriptors, timeout: 1_500, killSignal: "SIGKILL",
        });
        if (!result.error) return result.status === 0;
        // 源码入口没有原生构建产物时，只保留原有普通文件许可。
        if (result.error.code !== "ENOENT") return false;
    }
    return ordinaryPermissions(leaf);
}

function edit(request) {
    if (process.platform !== "darwin" && process.platform !== "linux") return { status: "unavailable" };
    if (!request.leaf || request.leaf === "." || request.leaf === ".." || /[\/\\:\x00-\x1f\x7f]/u.test(request.leaf)) return { status: "denied" };
    const noFollow = process.platform === "darwin" ? 0x20000000 : constants.O_NOFOLLOW;
    const temporary = `.lazygoal-editor-${randomUUID()}`;
    let original;
    let staged;
    let created;
    let replaced = false;
    try {
        if (!verifyDirectories(request)) return { status: "denied" };
        if (!equalStamp(request.stamp, lstatSync(request.leaf, { bigint: true }))) return { status: "conflict" };
        original = openSync(request.leaf, constants.O_RDWR | constants.O_NONBLOCK | noFollow);
        const before = fstatSync(original, { bigint: true });
        if (!equalStamp(request.stamp, before)) return { status: "conflict" };
        if (before.uid !== BigInt(process.getuid()) || (before.mode & 0o200n) === 0n || (before.mode & 0o7000n) !== 0n) return { status: "denied" };
        // 预检只读同一父目录和叶节点，不创建临时文件，也不能替代提交前的最后一次复核。
        if (request.operation === "preflight") {
            accessSync(".", constants.W_OK | constants.X_OK);
            if (!supportedMetadata(request.leaf, "inspect", original)) return { status: "metadata" };
            if (!equalStamp(request.stamp, lstatSync(request.leaf, { bigint: true }))) return { status: "conflict" };
            return { status: "writable" };
        }
        if (request.operation !== "save" || typeof request.text !== "string") return { status: "denied" };
        const bytes = Buffer.from(request.text, "utf-8");
        if (bytes.byteLength > MAX_BYTES) return { status: "denied" };
        const writeFlag = process.platform === "darwin" ? constants.O_RDWR : constants.O_WRONLY;
        staged = openSync(temporary, writeFlag | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600);
        created = stamp(fstatSync(staged, { bigint: true }));
        if (fstatSync(staged, { bigint: true }).gid !== before.gid) fchownSync(staged, Number(before.uid), Number(before.gid));
        fchmodSync(staged, Number(before.mode & 0o777n));
        writeFileSync(staged, bytes);
        if (process.platform === "darwin" && !supportedMetadata(request.leaf, "copy", original, staged)) {
            if (!equalStamp(request.stamp, fstatSync(original, { bigint: true }))) return { status: "conflict" };
            return { status: "metadata" };
        }
        fsyncSync(staged);
        const installed = stamp(fstatSync(staged, { bigint: true }));
        if (!verifyDirectories(request)) return { status: "denied" };
        if (!supportedMetadata(request.leaf, "verify", original, staged)) {
            if (!equalStamp(request.stamp, fstatSync(original, { bigint: true }))) return { status: "conflict" };
            return { status: "metadata" };
        }
        if (!equalStamp(installed, lstatSync(temporary, { bigint: true }))) return { status: "denied" };
        if (hash(boundedBytes(original)) !== request.digest || !equalStamp(request.stamp, fstatSync(original, { bigint: true }))
            || !equalStamp(request.stamp, lstatSync(request.leaf, { bigint: true }))) return { status: "conflict" };
        renameSync(temporary, request.leaf);
        replaced = true;
        // 若外部进程仍握住旧 inode，尽可能保留在最后一次检查之后写入的内容。
        const displaced = boundedBytes(original);
        const captured = fstatSync(original, { bigint: true });
        const changed = displaced.byteLength > MAX_BYTES || BigInt(displaced.byteLength) !== captured.size || hash(displaced) !== request.digest;
        if (changed) return { status: "unconfirmed", ...(displaced.byteLength <= MAX_BYTES && BigInt(displaced.byteLength) === captured.size
            ? { displaced: displaced.toString("base64") } : {}) };
        if (!verifyDirectories(request) || !same(installed, lstatSync(request.leaf, { bigint: true }))) return { status: "unconfirmed" };
        return { status: "saved" };
    } catch (error) {
        if (replaced) return { status: "unconfirmed" };
        if (["ENOENT", "ENOTDIR"].includes(error?.code)) return { status: "conflict" };
        if (["EACCES", "EPERM", "ELOOP", "EMLINK", "EROFS"].includes(error?.code)) return { status: "denied" };
        return { status: "unavailable" };
    } finally {
        if (staged !== undefined) closeSync(staged);
        if (original !== undefined) closeSync(original);
        if (created && !replaced) {
            try { if (same(created, lstatSync(temporary, { bigint: true }))) unlinkSync(temporary); }
            catch { /* 不触碰不再属于本次尝试的节点。 */ }
        }
    }
}

try {
    process.stdout.write(JSON.stringify(edit(JSON.parse(readFileSync(0, "utf-8")))));
} catch { process.exitCode = 1; }
