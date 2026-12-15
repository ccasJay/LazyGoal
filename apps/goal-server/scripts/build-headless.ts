import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { chmod, copyFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { headlessAgentEvidence, resolveHeadlessAgent } from "../src/headless-agent";
import { buildRuntimeBundles } from "./build-sidecar";
import { REPOSITORY_ROOT } from "./sidecar-manifest";

const app = join(REPOSITORY_ROOT, "apps", "goal-server");
const output = join(app, "build", "headless");
const archive = output + ".tar.gz";

function git(...args: string[]): string {
    return execFileSync("git", args, { cwd: REPOSITORY_ROOT, encoding: "utf8" }).trim();
}

async function hash(file: string): Promise<string> {
    const sha = createHash("sha256");
    for await (const chunk of createReadStream(file)) sha.update(chunk);
    return sha.digest("hex");
}

if (process.platform !== "linux" || process.arch !== "x64" || process.versions.node !== "24.24.0") {
    throw new Error("The standalone build requires Node 24.24.0 on Linux x64");
}
if (git("status", "--porcelain", "--", "apps/goal-server", "packages", "package.json", "package-lock.json")) {
    throw new Error("Commit the runtime source before building an artifact");
}
const commit = git("rev-parse", "HEAD");
const locks = git("ls-files", "package-lock.json", "packages/*/package-lock.json").split("\n");
const lockHash = createHash("sha256");
for (const file of locks) lockHash.update(file + "\0" + await hash(join(REPOSITORY_ROOT, file)) + "\n");

await buildRuntimeBundles(output, [{ entryPoint: join(app, "src", "cli.ts"), outfile: "cli.mjs" }]);
await copyFile(process.execPath, join(output, "node"));
await chmod(join(output, "node"), 0o755);
await writeFile(join(output, "lazygoal"), [
    "#!/bin/sh", "set -eu",
    'dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)',
    'export LAZYGOAL_RG_PATH="$dir/bin/rg"',
    'exec "$dir/node" --disable-warning=ExperimentalWarning "$dir/cli.mjs" "$@"', "",
].join("\n"), { mode: 0o755 });
const manifest = { commit, lockSha256: lockHash.digest("hex"), node: process.version,
    platform: process.platform, arch: process.arch, headlessAgent: headlessAgentEvidence(resolveHeadlessAgent()) };
await writeFile(join(output, "manifest.json"), JSON.stringify(manifest) + "\n");
const checksums: string[] = [];
for (const entry of await readdir(output, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    checksums.push(await hash(file) + "  " + file.slice(output.length + 1));
}
await writeFile(join(output, "SHA256SUMS"), checksums.sort().join("\n") + "\n");
execFileSync("tar", [
    "--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "--mode=go-w,a+rX",
    "-czf", archive, "-C", output, ".",
]);
const sha256 = await hash(archive);
await writeFile(archive + ".sha256", sha256 + "  headless.tar.gz\n");
console.log(JSON.stringify({ ...manifest, sha256 }));
