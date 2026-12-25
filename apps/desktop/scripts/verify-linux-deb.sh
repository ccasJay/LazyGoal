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
for resource in desktop-sidecar.mjs database-worker.mjs ledger.mjs collaboration.mjs conversation.mjs codex/bin/codex licenses/codex-LICENSE licenses/a2a-LICENSE; do
    [[ -s "$assets/$resource" ]]
done
for exe in "$bin/lazygoal-desktop" "$bin/lazygoal-node"; do
    [[ -x "$exe" ]]
    header=$(readelf --file-header "$exe")
    grep -q 'Advanced Micro Devices X86-64' <<<"$header"
    # Ubuntu 22.04 的 glibc 上限同样适用于随包 Node 。
    versions=$(readelf --version-info "$exe")
    max_glibc=$(awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^GLIBC_[0-9]+(\.[0-9]+)+$/) print substr($i, 7) }' <<<"$versions" | sort -V | tail -n 1)
    if [[ -n $max_glibc ]] && dpkg --compare-versions "$max_glibc" gt 2.35; then
        echo "$exe requires GLIBC_$max_glibc, above the Ubuntu 22.04 baseline (2.35)" >&2
        exit 1
    fi
done
"$bin/lazygoal-node" --version
[[ ! -e "$assets/worker-process-entry.mjs" && ! -e "$assets/delegation-worker.mjs" ]]
(cd "$repo" && node --import tsx apps/goal-server/scripts/smoke-sidecar.ts --extracted-deb "$root")

# 不安装软件包、不借用仓库资源，用隔离的桌面会话验证原生宿主启动和关窗。
mkdir -m 700 "$work/home" "$work/runtime" "$work/data"
cd "$work"
export HOME="$work/home" XDG_RUNTIME_DIR="$work/runtime" XDG_DATA_HOME="$work/data"
export LAZYGOAL_HOME="$work/home/lazygoal" LIBGL_ALWAYS_SOFTWARE=1
log="$XDG_DATA_HOME/dev.lazygoal.desktop/logs/sidecar.log"
if xvfb-run -a -e "$work/xvfb.log" dbus-run-session -- bash "$repo/apps/desktop/scripts/verify-linux-native-window.sh" \
    "$bin/lazygoal-desktop" "$log"; then
    :
else
    status=$?
    if [[ -s $work/xvfb.log ]]; then
        printf 'Xvfb / Xauthority log:\n' >&2
        tail -60 "$work/xvfb.log" >&2
    fi
    exit "$status"
fi
