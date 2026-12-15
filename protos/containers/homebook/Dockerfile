# protos/homebook: Homebook's sandbox ledger (:5280), the hub every other app talks to. OMS Alterego's ledger server in
# sandbox mode, with the sandbox pages it serves (Homebook, InsitePro, the vendor app, the customer app) built here,
# and the files it reads from other projects: SpaceCraft's Homebook link, quote engine and catalogue, Timeline's planner, and the
# Conversation Recorder page. Its ledger, files, context and save points live in the homebook-sandbox volume.
FROM localhost/protos/base

COPY --chown=node:node ["OMS Alterego", "/protos/OMS Alterego"]
COPY --chown=node:node ["Conversation Recorder", "/protos/Conversation Recorder"]
COPY --chown=node:node ["Timeline Alterego/server", "/protos/Timeline Alterego/server"]
COPY --chown=node:node ["SpaceCraft Alterego/engine", "/protos/SpaceCraft Alterego/engine"]
COPY --chown=node:node ["SpaceCraft Alterego/prototype-3/js/roster_link.js", "/protos/SpaceCraft Alterego/prototype-3/js/roster_link.js"]
COPY --chown=node:node ["SpaceCraft Alterego/prototype-3/data/hl_catalogue.js", "/protos/SpaceCraft Alterego/prototype-3/data/hl_catalogue.js"]
COPY --chown=node:node ["SpaceCraft Alterego/prototype-3/data/roster_ids.js", "/protos/SpaceCraft Alterego/prototype-3/data/roster_ids.js"]

WORKDIR "/protos/OMS Alterego/oms-console"
RUN npm ci && npm --prefix server ci && npm --prefix "../../Timeline Alterego/server" ci --omit=dev \
 && bash scripts/make-sandbox.sh

WORKDIR "/protos/OMS Alterego/oms-console/server"
ENV ROSTER_MODE=sandbox
CMD ["node", "src/index.js"]
