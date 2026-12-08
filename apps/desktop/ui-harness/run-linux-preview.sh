#!/usr/bin/env bash
set -euo pipefail

if [[ $(uname -s) != Linux || $# -ne 1 ]]; then
    echo "Usage on Linux: npm --prefix apps/desktop run test:ui-harness:linux -- /absolute/path/package.deb" >&2
    exit 2
fi
deb=$(realpath -- "$1")
[[ -f "$deb" && "$deb" == *.deb ]] || { echo "Expected a LazyGoal .deb file." >&2; exit 2; }
for command in dpkg-deb Xvfb xvfb-run xauth dbus-run-session openbox wmctrl tauri-driver WebKitWebDriver; do
    command -v "$command" >/dev/null || { echo "Linux WDIO dependency missing: $command" >&2; exit 2; }
done
[[ $(dpkg-deb -f "$deb" Architecture) == amd64 ]]
[[ $(dpkg-deb -f "$deb" Package) == lazy-goal-desktop ]]

harness=$(cd -- "$(dirname -- "$0")" && pwd)
wdio="$harness/../node_modules/@wdio/cli/bin/wdio.js"
[[ -f "$wdio" ]] || { echo "Install desktop dependencies with npm --prefix apps/desktop ci." >&2; exit 2; }

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
dpkg-deb -x "$deb" "$work/package"

export LAZYGOAL_WDIO_APP="$work/package/usr/bin/lazygoal-desktop"
export LAZYGOAL_WDIO_SIDECAR="$work/package/usr/lib/LazyGoal Desktop/sidecar"
export LAZYGOAL_WDIO_DRIVER
LAZYGOAL_WDIO_DRIVER=$(command -v tauri-driver)
[[ -x "$LAZYGOAL_WDIO_APP" && -s "$LAZYGOAL_WDIO_SIDECAR/desktop-sidecar.mjs" ]] || {
    echo "The package is missing the desktop host or its sidecar." >&2
    exit 2
}
mkdir -p "$harness/.artifacts"
export LAZYGOAL_WDIO_ARTIFACTS
LAZYGOAL_WDIO_ARTIFACTS=$(mktemp -d "$harness/.artifacts/linux-preview.XXXXXX")

unset NODE_OPTIONS
export HOME="$work/home" XDG_DATA_HOME="$work/home/data" XDG_CONFIG_HOME="$work/home/config"
export XDG_CACHE_HOME="$work/home/cache" XDG_RUNTIME_DIR="$work/runtime" LAZYGOAL_HOME="$work/lazygoal"
mkdir -m 700 -p "$HOME" "$XDG_RUNTIME_DIR" "$LAZYGOAL_HOME"
export GDK_BACKEND=x11 LIBGL_ALWAYS_SOFTWARE=1

echo "Native Linux WDIO artifacts: $LAZYGOAL_WDIO_ARTIFACTS"
cd "$work"
if ! xvfb-run -a -e "$LAZYGOAL_WDIO_ARTIFACTS/xvfb.log" \
    -s '-screen 0 1280x900x24 -nolisten tcp' dbus-run-session -- bash -e -c '
    openbox >"$LAZYGOAL_WDIO_ARTIFACTS/openbox.log" 2>&1 &
    wm=$!
    trap '"'"'kill "$wm" 2>/dev/null || true; wait "$wm" 2>/dev/null || true'"'"' EXIT
    node "$1" run "$2"
' linux-wdio "$wdio" "$harness/wdio.linux-preview.conf.mjs"; then
    sidecar_log="$XDG_DATA_HOME/dev.lazygoal.desktop/logs/sidecar.log"
    printf 'WDIO sidecar lifecycle (isolated session):\n' >&2
    if [[ -s "$sidecar_log" ]]; then
        grep -Eo 'sidecar ready on port [0-9]+|sidecar exited \(exit status: [0-9]+\)|startup timed out|spawn failed|closed before ready' "$sidecar_log" | tail -20 >&2 || true
    else
        printf 'No sidecar log was written.\n' >&2
    fi
    if [[ -s "$LAZYGOAL_WDIO_ARTIFACTS/xvfb.log" ]]; then
        sed -n '1,18p' "$LAZYGOAL_WDIO_ARTIFACTS/xvfb.log" >&2
    fi
    exit 1
fi
