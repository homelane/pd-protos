# protos/sku-creator: SKU Creator v1 (API :4100, page :5195), run with npm run dev; the same image serves the
# catalogue storefront alone (:5260). Built on protos/spacecraft because its export writes SpaceCraft's catalogue and
# its storefront prices with SpaceCraft's quote engine; compose.yaml shares the catalogue with SpaceCraft through the
# sc-catalogue volume. Homebook's catalogue file comes along so the export can write it. Its database and uploads
# live in volumes; server/.env (Claude) is passed in at run time, never built in.
FROM localhost/protos/spacecraft

COPY --chown=node:node ["SKU Creator Alterego", "/protos/SKU Creator Alterego"]
COPY --chown=node:node ["OMS Alterego/oms-console/src/data", "/protos/OMS Alterego/oms-console/src/data"]

WORKDIR "/protos/SKU Creator Alterego"
RUN npm ci && mkdir -p server/.data server/storage

CMD ["npm", "run", "dev"]
