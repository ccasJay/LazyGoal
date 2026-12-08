import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const smoke = fileURLToPath(new URL("../apps/desktop/scripts/verify-linux-native-window.sh", import.meta.url));

async function runSmoke(t, scenario) {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-native-smoke-test-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const scripts = {
        openbox: "exec /bin/sleep 45",
        sleep: "exec /bin/sleep 0.01", // Speed up polling in the mock, not in the native smoke.
        wmctrl: `case "$1" in
    -m)
        count=0
        [[ ! -f wm.poll ]] || read -r count <wm.poll
        printf '%s\\n' "$((count + 1))" >wm.poll
        if [[ $SCENARIO == no-wm ]] || (( count < 2 )); then exit 1; fi
        touch wm.ready
        echo 'Name: Openbox'
        ;;
    -lp|-lpGx)
        echo '0x00000002 0 999999 fixture LazyGoal'
        if [[ $SCENARIO != no-window && -f app.pid ]]; then
            printf '0x00000011 0 %s fixture LazyGoal\\n' "$(cat app.pid)"
        fi
        ;;
    -ic)
        [[ "$2" == 0x00000011 && -f unauthenticated.checked ]] || exit 1
        echo "$2" >close.request
        if [[ $SCENARIO != no-exit ]]; then touch close.received; fi
        ;;
    *) exit 1 ;;
esac`,
        curl: `if [[ -f close.received ]]; then [[ $SCENARIO == leak-port ]] && exit 0; exit 7; fi
touch unauthenticated.checked
if [[ $SCENARIO == bad-auth ]]; then printf '200'; else printf '401'; fi`,
        desktop: `[[ -f wm.ready && $GDK_BACKEND == x11 ]] || exit 73
echo "$$" >app.pid
echo 'sidecar ready on port 45678' >"$SIDECAR_LOG"
while [[ ! -f close.received ]]; do /bin/sleep 0.01; done
if [[ $SCENARIO != bad-sidecar-exit ]]; then echo 'sidecar exited (exit status: 0)' >>"$SIDECAR_LOG"; fi`,
    };
    for (const [name, content] of Object.entries(scripts)) {
        await writeFile(join(root, name), "#!/usr/bin/env bash\nset -euo pipefail\n" + content + "\n", { mode: 0o700 });
    }
    const log = join(root, "sidecar.log");
    const result = spawnSync("bash", [smoke, join(root, "desktop"), log], {
        cwd: root,
        env: { ...process.env, PATH: root + delimiter + process.env.PATH, GDK_BACKEND: "wayland", SCENARIO: scenario, SIDECAR_LOG: log },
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
    });
}
