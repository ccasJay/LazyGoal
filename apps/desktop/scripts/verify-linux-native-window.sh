#!/usr/bin/env bash
# Runs only inside the caller's isolated Xvfb, D-Bus and HOME.
set -euo pipefail
export LC_ALL=C GDK_BACKEND=x11

host=$1
log=$2
phase="Openbox readiness"
app=
window=
port=

openbox >openbox.log 2>&1 &
wm=$!
cleanup() {
    local status=$?
    if (( status != 0 )); then
        printf 'Native Linux smoke failed at %s (app PID=%s, window=%s, port=%s)\n' \
            "$phase" "${app:-none}" "${window:-none}" "${port:-none}" >&2
        printf 'Window manager:\n' >&2
        wmctrl -m >&2 || true
        printf 'Managed windows (PID, geometry, class):\n' >&2
        wmctrl -lpGx >&2 || true
        printf 'Native process state:\n' >&2
        ps -o pid,ppid,stat,comm -p "$wm${app:+,$app}" >&2 || true
        printf 'Desktop / window manager logs:\n' >&2
        cat desktop.log openbox.log >&2 2>/dev/null || true
        if [[ -f $log ]]; then
            printf 'Sidecar log:\n' >&2
            cat "$log" >&2 || true
        fi
    fi
    if [[ -n $app ]]; then
        kill "$app" 2>/dev/null || true
        wait "$app" 2>/dev/null || true
    fi
    kill "$wm" 2>/dev/null || true
    wait "$wm" 2>/dev/null || true
    exit "$status"
}
trap cleanup EXIT
fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

# Do not let a newly launched GTK window race an unmanaged X11 display.
manager_ready=
for ((attempt = 0; attempt < 32; attempt++)); do
    if ! kill -0 "$wm" 2>/dev/null; then fail "Openbox exited before claiming the display"; fi
    if manager=$(wmctrl -m 2>/dev/null) && grep -qx 'Name: Openbox' <<<"$manager"; then
        manager_ready=1
        break
    fi
    sleep 0.25
done
[[ -n $manager_ready ]] || fail "Openbox did not advertise EWMH before the readiness deadline"
echo "Native smoke: Openbox ready"

phase="desktop window and sidecar readiness"
"$host" >desktop.log 2>&1 &
app=$!
for ((attempt = 0; attempt < 120; attempt++)); do
    if ! kill -0 "$app" 2>/dev/null; then
        status=0
        wait "$app" || status=$?
        app=
        fail "Desktop exited before its preview was ready (status $status)"
    fi
    if [[ -f $log ]]; then
        port=$(sed -n 's/.*sidecar ready on port \([0-9][0-9]*\).*/\1/p' "$log" | tail -n 1)
    fi
    window=$(wmctrl -lp 2>/dev/null | awk -v pid="$app" '$3 == pid { print $1; exit }' || true)
    if [[ -n $port && -n $window ]]; then break; fi
    sleep 0.25
done
[[ -n $port ]] || fail "Sidecar did not report READY before the deadline"
[[ -n $window ]] || fail "No managed window for the launched desktop PID before the deadline"
echo "Native smoke: desktop PID $app owns window $window; sidecar ready on port $port"

phase="preview authentication"
http_status=$(curl --noproxy '*' --max-time 2 --silent --output /dev/null --write-out '%{http_code}' \
    "http://127.0.0.1:$port/api/preview") || fail "Could not reach the preview port"
[[ $http_status == 401 ]] || fail "Uncredentialed preview returned HTTP $http_status instead of 401"
echo "Native smoke: uncredentialed preview returned HTTP 401"

phase="native close request"
wmctrl -ic "$window" || fail "Window manager rejected the native close request"
echo "Native smoke: native close requested for window $window"
phase="desktop exit after native close"
for ((attempt = 0; attempt < 120; attempt++)); do
    if ! kill -0 "$app" 2>/dev/null; then break; fi
    sleep 0.25
done
! kill -0 "$app" 2>/dev/null || fail "Desktop remained alive after native close"
status=0
wait "$app" || status=$?
app=
(( status == 0 )) || fail "Desktop exited with status $status instead of 0"
echo "Native smoke: desktop exited with status 0"

phase="sidecar shutdown"
grep -Fq 'sidecar exited (exit status: 0)' "$log" || fail "Sidecar did not log a clean exit"
if curl --noproxy '*' --max-time 2 --silent "http://127.0.0.1:$port/api/preview" >/dev/null; then
    fail "The sidecar still responds after the Linux window closed"
fi
echo "Native Linux window and bundled sidecar started and closed"
