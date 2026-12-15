# protos/factory: the factory planner (:5270). It runs on SKU Creator V2's installs and draws modules with V2's own
# geometry, so V2's workspace is installed here first, then the planner beside it, as on the Mac. Its store, V2
# catalogue copy and batches' machine files live in the factory-data volume. The factories' own test exports hold real
# customer names and stay out of the image. Its agents use ~/.protos/claude.env, mounted read-only at run time.
FROM localhost/protos/base

COPY --chown=node:node ["SKU Creator V2", "/protos/SKU Creator V2"]
WORKDIR "/protos/SKU Creator V2"
RUN npm ci

COPY --chown=node:node ["Factory Alterego", "/protos/Factory Alterego"]
WORKDIR "/protos/Factory Alterego"
RUN mkdir -p .data

CMD ["npm", "start"]
