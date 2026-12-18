ARG TASK_IMAGE
ARG API_IMAGE
FROM ${API_IMAGE} AS api
FROM ${TASK_IMAGE}

COPY --from=api /srv/warehouse-api/server.js /srv/warehouse-api/server.js

RUN set -eux; \
    apt-get update; \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends procps libstdc++6 bash coreutils tar; \
    rm -rf /var/lib/apt/lists/*; \
    command -v pgrep; command -v pkill; command -v sha256sum; command -v tar; \
    command -v chown; command -v install; command -v stat; command -v readlink; command -v bash
