#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C

if [[ $# -ne 1 ]]; then
    echo "Usage: bash apps/desktop/scripts/verify-linux-deb.sh <package.deb>" >&2
    exit 2
fi
deb=$(realpath "$1")
repo=$(cd -- "$(dirname -- "$0")/../../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
root="$work/package"

[[ $(dpkg-deb --field "$deb" Architecture) == amd64 ]]
depends=$(dpkg-deb --field "$deb" Depends)
[[ $depends == *libwebkit2gtk-4.1-0* && $depends == *libgtk-3-0* ]]
dpkg-deb --extract "$deb" "$root"
assets="$root/usr/lib/LazyGoal Desktop/sidecar"
bin="$root/usr/bin"
[[ -n $(find "$root/usr/share/applications" -name '*.desktop' -print -quit) ]]
for resource in desktop-sidecar.mjs worker-process-entry.mjs program-worker.cjs prompting/profile@1.njk assets/spec-prompt.md; do
    [[ -s "$assets/$resource" ]]
done
for exe in "$bin/lazygoal-desktop" "$bin/lazygoal-node" "$assets/bin/rg"; do
    [[ -x "$exe" ]]
    header=$(readelf --file-header "$exe")
    grep -q 'Advanced Micro Devices X86-64' <<<"$header"
    # Ubuntu 22.04 的 glibc 上限同样适用于随包 Node 和 rg。
    versions=$(readelf --version-info "$exe")
    max_glibc=$(awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^GLIBC_[0-9]+(\.[0-9]+)+$/) print substr($i, 7) }' <<<"$versions" | sort -V | tail -n 1)
    if [[ -n $max_glibc ]] && dpkg --compare-versions "$max_glibc" gt 2.35; then
        echo "$exe requires GLIBC_$max_glibc, above the Ubuntu 22.04 baseline (2.35)" >&2
        exit 1
    fi
done
"$bin/lazygoal-node" --version
"$assets/bin/rg" --version
(cd "$repo" && node --import tsx apps/goal-server/scripts/smoke-sidecar.ts --extracted-deb "$root")

# 不安装软件包、不借用仓库资源，用隔离的桌面会话验证原生宿主启动和关窗。
mkdir -m 700 "$work/home" "$work/runtime" "$work/data"
cd "$work"
export HOME="$work/home" XDG_RUNTIME_DIR="$work/runtime" XDG_DATA_HOME="$work/data"
export LAZYGOAL_HOME="$work/home/lazygoal" LIBGL_ALWAYS_SOFTWARE=1
log="$XDG_DATA_HOME/dev.lazygoal.desktop/logs/sidecar.log"
xvfb-run -a dbus-run-session -- bash -euo pipefail -s -- "$bin/lazygoal-desktop" "$log" <<'NATIVE'
host=$1
log=$2
openbox >openbox.log 2>&1 &
wm=$!
"$host" >desktop.log 2>&1 &
app=$!
cleanup() {
    status=$?
    if (( status != 0 )); then
        cat desktop.log openbox.log >&2
        if [[ -f $log ]]; then cat "$log" >&2; fi
    fi
    kill "$app" "$wm" 2>/dev/null || true
    wait "$app" "$wm" 2>/dev/null || true
    exit "$status"
}
trap cleanup EXIT
port=
window=
for _ in $(seq 1 120); do
    kill -0 "$app"
    if [[ -f $log ]]; then port=$(sed -n 's/.*sidecar ready on port \([0-9][0-9]*\).*/\1/p' "$log" | tail -n 1); fi
    window=$(wmctrl -lp 2>/dev/null | awk -v pid="$app" '$3 == pid { print $1; exit }' || true)
    if [[ -n $port && -n $window ]]; then break; fi
    sleep 0.25
done
[[ -n $port && -n $window ]]
[[ $(curl --noproxy '*' --max-time 2 --silent --output /dev/null --write-out '%{http_code}' "http://127.0.0.1:$port/api/preview") == 401 ]]
wmctrl -ic "$window"
for _ in $(seq 1 120); do
    if ! kill -0 "$app" 2>/dev/null; then break; fi
    sleep 0.25
done
! kill -0 "$app" 2>/dev/null
wait "$app"
grep -q 'sidecar exited (exit status: 0)' "$log"
if curl --noproxy '*' --max-time 2 --silent "http://127.0.0.1:$port/api/preview" >/dev/null; then
    echo "The sidecar still responds after the Linux window closed" >&2
    exit 1
fi
echo "Native Linux window and bundled sidecar started and closed"
NATIVE
