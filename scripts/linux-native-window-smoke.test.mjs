import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const smoke = fileURLToPath(new URL("../apps/desktop/scripts/verify-linux-native-window.sh", import.meta.url));

async function runSmoke(t, scenario) {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-native-smoke-test-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    // The smoke still exhausts its real retries and parses real wmctrl/sed/awk output.
    // Bash functions avoid starting a new environment + interpreter + sleep for every poll.
    const fixtureEnv = join(root, "mock-commands.bash");
    await writeFile(fixtureEnv, `sleep() {
    if [[ $1 != 0.25 ]]; then /bin/sleep "$@"; return; fi
    # Only a successfully signalled desktop still needs CPU time to finish exiting.
    if [[ -f close.received ]]; then /bin/sleep 0.01; fi
}
wmctrl() {
    case "$1" in
        -m)
            local count=0
            [[ ! -f wm.poll ]] || read -r count <wm.poll
            printf '%s\\n' "$((count + 1))" >wm.poll
            if [[ $SCENARIO == no-wm ]] || (( count < 2 )); then return 1; fi
            : >wm.ready
            printf 'Name: Openbox\\n'
            ;;
        -lp|-lpGx)
            # Synchronize the first normal query with startup. Diagnostics must never wait.
            if [[ $1 == -lp && ! -f desktop.ready ]]; then
                IFS= read -r _ <ready.fifo || return 1
                : >desktop.ready
            fi
            local owner=0
            if [[ -f app.pid ]]; then read -r owner <app.pid; fi
            printf '0x00000002 0 %s fixture LazyGoal\\n' "$((owner + 1))"
            if [[ $SCENARIO != no-window ]] && (( owner > 0 )); then
                printf '0x00000011 0 %s fixture LazyGoal\\n' "$owner"
            fi
            ;;
        -ic)
            [[ "$2" == 0x00000011 && -f unauthenticated.checked ]] || return 1
            printf '%s\\n' "$2" >close.request
            if [[ $SCENARIO != no-exit ]]; then
                : >close.received
                printf 'close\\n' >close.fifo
            fi
            ;;
        *) return 1 ;;
    esac
}
curl() {
    if [[ -f close.received ]]; then [[ $SCENARIO == leak-port ]] && return 0; return 7; fi
    : >unauthenticated.checked
    if [[ $SCENARIO == bad-auth ]]; then printf '200'; else printf '401'; fi
}
`);
    const pipes = spawnSync("mkfifo", [join(root, "ready.fifo"), join(root, "close.fifo")], { encoding: "utf8" });
    assert.ifError(pipes.error);
    assert.equal(pipes.status, 0, pipes.stderr);
    const scripts = {
        openbox: "exec /bin/sleep 45",
        desktop: `[[ -f wm.ready && $GDK_BACKEND == x11 ]] || exit 73
printf '%s\\n' "$$" >app.pid
printf 'sidecar ready on port 45678\\n' >"$SIDECAR_LOG"
printf 'ready\\n' >ready.fifo
IFS= read -r _ <close.fifo
if [[ $SCENARIO != bad-sidecar-exit ]]; then printf 'sidecar exited (exit status: 0)\\n' >>"$SIDECAR_LOG"; fi`,
    };
    for (const [name, content] of Object.entries(scripts)) {
        await writeFile(join(root, name), "#!/usr/bin/env bash\nset -euo pipefail\n" + content + "\n", { mode: 0o700 });
    }
    const log = join(root, "sidecar.log");
    const result = spawnSync("bash", [smoke, join(root, "desktop"), log], {
        cwd: root,
        env: { ...process.env, PATH: root + delimiter + process.env.PATH, BASH_ENV: fixtureEnv, GDK_BACKEND: "wayland", SCENARIO: scenario, SIDECAR_LOG: log },
        encoding: "utf8",
        timeout: 15_000,
    });
    assert.ifError(result.error);
    return { ...result, root };
}

test("native preview waits for Openbox, closes its own window, and verifies auth and exit", async t => {
    const result = await runSmoke(t, "ok");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Openbox ready[\s\S]+owns window 0x00000011[\s\S]+HTTP 401[\s\S]+native close requested[\s\S]+desktop exited with status 0/);
    assert.match(result.stdout, /Native Linux window and bundled sidecar started and closed/);
    assert.equal((await readFile(join(result.root, "close.request"), "utf8")).trim(), "0x00000011");
    assert.ok(Number((await readFile(join(result.root, "wm.poll"), "utf8")).trim()) >= 3);
});

for (const [scenario, phase, error] of [
    ["no-wm", "Openbox readiness", "Openbox did not advertise EWMH"],
    ["no-window", "desktop window and sidecar readiness", "No managed window for the launched desktop PID"],
    ["bad-auth", "preview authentication", "returned HTTP 200 instead of 401"],
    ["no-exit", "desktop exit after native close", "Desktop remained alive after native close"],
    ["bad-sidecar-exit", "sidecar shutdown", "Sidecar did not log a clean exit"],
    ["leak-port", "sidecar shutdown", "The sidecar still responds"],
]) {
    test(`native preview reports the failing phase: ${scenario}`, async t => {
        const result = await runSmoke(t, scenario);
        assert.equal(result.status, 1, result.stdout + result.stderr);
        assert.ok(result.stderr.includes(`failed at ${phase}`), result.stderr);
        assert.ok(result.stderr.includes(error), result.stderr);
        assert.match(result.stderr, /Managed windows \(PID, geometry, class\)/);
        assert.doesNotMatch(result.stdout, /started and closed/);
        if (scenario === "no-window") {
            const owner = Number((await readFile(join(result.root, "app.pid"), "utf8")).trim());
            assert.ok(Number.isSafeInteger(owner) && owner > 0);
            assert.ok(result.stderr.includes(`0x00000002 0 ${owner + 1} fixture LazyGoal`), result.stderr);
            assert.match(result.stderr, /port=45678/);
            await assert.rejects(access(join(result.root, "unauthenticated.checked")), { code: "ENOENT" });
            await assert.rejects(access(join(result.root, "close.request")), { code: "ENOENT" });
        }
    });
}
