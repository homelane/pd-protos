# protos/3d-studio: the 3D Studio (:5285). Like the factory planner it runs on SKU Creator V2's installs (its
# node_modules is a link to V2's, made here as npm run setup makes it on the Mac). It reads V2's token and adds to V2's
# 3D spend ledger in the shared v2-data volume, and uses V2's key, mounted read-only at run time.
FROM localhost/protos/base

COPY --chown=node:node ["SKU Creator V2", "/protos/SKU Creator V2"]
WORKDIR "/protos/SKU Creator V2"
RUN npm ci

COPY --chown=node:node ["3D Studio Alterego", "/protos/3D Studio Alterego"]
WORKDIR "/protos/3D Studio Alterego"
RUN ln -s "../SKU Creator V2/node_modules" node_modules && mkdir -p .data "../SKU Creator V2/.data"

CMD ["npm", "start"]
