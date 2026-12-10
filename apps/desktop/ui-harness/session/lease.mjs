import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function alive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

// O_EXCL, not an up-front pid check. Never signal the pid in this file.
export async function claim(path, record) {
  const content = JSON.stringify(record);
  try { await writeFile(path, content, { flag: "wx", mode: 0o600 }); }
  catch (e) {
    if (e.code !== "EEXIST") throw e;
    throw new Error(`Already reserved: ${path}. Close the running harness first. If its owner crashed, check the recorded PID and remove only this stale lock.`);
  }
  return async () => {
    if (await readFile(path, "utf8").catch(() => "") === content) await unlink(path);
  };
}

export async function reserveNative() {
  const dir = join(tmpdir(), `lazygoal-native-ui-${process.getuid()}`);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  return claim(join(dir, "harness.lock"), { pid: process.pid });
}
