import type { SupervisionDetail, SupervisionRepository } from "../../../../packages/web-contracts/src/wire";
import { writableFile } from "./brief";
import { gitObject } from "./exploration";
import { verifyRepo } from "./workspace";

type Candidate = { repository: SupervisionRepository; candidate: string; paths: string[] };

/** 只从已验收的提交读取授权路径，不读取用户工作树。导出的补丁与预览使用同一对提交。 */
export async function acceptedResults({ repository, candidate, paths }: Candidate): Promise<SupervisionDetail> {
    await verifyRepo(repository);
    if (![repository.baseline, candidate].every(id => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id)) ||
        !paths.length || !paths.every(writableFile)) throw Error("Invalid result scope");
    const args = ["--no-ext-diff", "--no-textconv", "--no-renames", repository.baseline, candidate, "--",
        ...paths.map(path => ":(literal)" + path)];
    const read = (args: string[], limit: number) => gitObject(repository.root, args, limit);
    const decode = (data: Buffer) => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);
    const records = decode(await read(["diff", "--raw", "--no-abbrev", "-z", ...args], 512 * 1024)).split("\0");
    const files = [];
    let remaining = 4 * 1024 * 1024;
    for (let i = 0; i < records.length - 1; i += 2) {
        const path = records[i + 1]!;
        const match = /^:\d{6} (100644|100755|000000) [a-f0-9]+ ([a-f0-9]{40,64}) [AMD]$/.exec(records[i]!);
        if (!match || !paths.includes(path)) throw Error("Unexpected result entry");
        if (match[1] === "000000") {
            files.push({ path, text: null });
            continue;
        }
        const data = await read(["cat-file", "blob", match[2]!], remaining + 1);
        remaining -= data.length;
        if (remaining < 0 || data.includes(0)) throw Error("Text preview unavailable");
        files.push({ path, text: decode(data) });
    }
    const patch = decode(await read(["diff", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", ...args], 8 * 1024 * 1024));
    return { kind: "results", candidate, files, patch };
}
