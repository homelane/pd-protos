# protos/base: what every Protos container starts from. Node 24 (every project's runtime), Python 3 (SpaceCraft v3 and
# v4 serve their files with it), tini to pass signals, and the gateway that lets the apps keep listening on 127.0.0.1.
# Build from the Protos folder: npm run containers -- build (it builds this image first, as the gateway service).
FROM node:24-bookworm-slim AS base

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 tini ca-certificates \
 && rm -rf /var/lib/apt/lists/*

ENV PROTOS=/protos \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

# /protos mirrors the Protos folder, so the paths one project uses to reach another stay as they are on the Mac.
# ~/.protos holds the keys compose.yaml mounts read-only (claude.env, sku-creator-v2.env, spacecraft-visitors/).
RUN mkdir -p /protos /home/node/.protos && chown -R node:node /protos /home/node/.protos
COPY --chmod=755 containers/base/gateway.mjs /usr/local/lib/protos/gateway.mjs

WORKDIR /protos
USER node
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "/usr/local/lib/protos/gateway.mjs"]
