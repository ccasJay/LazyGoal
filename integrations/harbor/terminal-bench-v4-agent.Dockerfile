ARG TASK_IMAGE
FROM ${TASK_IMAGE}

RUN set -eux; \
    if command -v apt-get >/dev/null 2>&1; then \
        apt-get update; \
        DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends procps libstdc++6 bash coreutils tar; \
        rm -rf /var/lib/apt/lists/*; \
    elif command -v dnf >/dev/null 2>&1; then \
        dnf install -y procps-ng libstdc++ bash coreutils tar; \
        dnf clean all; \
    else \
        echo "Unsupported package manager" >&2; \
        exit 1; \
    fi; \
    command -v pgrep; command -v pkill; command -v sha256sum; command -v tar; \
    command -v chown; command -v install; command -v stat; command -v readlink; command -v bash
