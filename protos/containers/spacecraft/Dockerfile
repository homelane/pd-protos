# protos/spacecraft: SpaceCraft Alterego as git tracks it, one image for its servers, each its own container in
# compose.yaml: v3 (:5199), v4 (:5210), v4's agent (:5211) and the plan lab (:5220). The `visitors` target adds
# Chromium for v4 for visitors (:5212), which draws each home in 3D with v3's own page.
# Left out by .dockerignore: saved homes and drawings (real customers), the builders' sheets and photos (mounted from
# this Mac), the bench's run outputs and the deploy build. The release gate's Chrome driver comes along for v4 for
# visitors, which imports it. SKU Creator, the AI showcase and AICore build on this image, since they run its engine.
FROM localhost/protos/base AS spacecraft

COPY --chown=node:node ["SpaceCraft Alterego", "/protos/SpaceCraft Alterego"]
COPY --chown=node:node ["tools/release", "/protos/tools/release"]
COPY --chown=node:node ["tools/lib.mjs", "/protos/tools/lib.mjs"]
# the folders compose.yaml puts volumes on, made here so the volumes start owned by the app's user
RUN mkdir -p "/protos/SpaceCraft Alterego/spacecraft-homes" "/protos/SpaceCraft Alterego/spacecraft-drawings" \
             "/protos/SpaceCraft Alterego/prototype-4/.data"

WORKDIR "/protos/SpaceCraft Alterego/prototype-4/external"
RUN npm ci --omit=dev

WORKDIR "/protos/SpaceCraft Alterego"
CMD ["python3", "serve-spacecraft.py"]


FROM spacecraft AS visitors
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-noto-core \
 && rm -rf /var/lib/apt/lists/*
USER node
# the sc-visitors-home volume's mount point, made as node so a new volume is node's (its token secret is written there)
RUN mkdir -m 700 -p /home/node/.protos/spacecraft-visitors
WORKDIR "/protos/SpaceCraft Alterego/prototype-4/external"
CMD ["node", "server/server.mjs"]
