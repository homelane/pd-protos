# protos/sku-creator-v2: SKU Creator V2 (screens and API :4192) as a service, with npm start: its own Postgres on
# 127.0.0.1:4196 inside the containers' shared network, the server restarted on a fault and a backup a day. Its store,
# backups, token and spend ledger live in the v2-data volume (the 3D Studio shares it for the token and its spend).
# V2's own Claude key is mounted read-only at run time. It reads SpaceCraft's catalogue, which comes along.
FROM localhost/protos/base

COPY --chown=node:node ["SKU Creator V2", "/protos/SKU Creator V2"]
COPY --chown=node:node ["SpaceCraft Alterego/prototype-3/data/hl_catalogue.js", "/protos/SpaceCraft Alterego/prototype-3/data/hl_catalogue.js"]

WORKDIR "/protos/SKU Creator V2"
RUN npm ci && mkdir -p .data

CMD ["npm", "start"]
