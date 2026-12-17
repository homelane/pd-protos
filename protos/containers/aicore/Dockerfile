# protos/aicore: AICore, a job rather than a server: npm run rebuild reads Homebook, SpaceCraft, the catalogue,
# Timeline, the website and SKU Creator into its store (read-only to them) and stops. Built on protos/spacecraft
# because it prices every design with SpaceCraft's design engine. Its store lives in the aicore-data volume.
FROM localhost/protos/spacecraft

COPY --chown=node:node ["AICore", "/protos/AICore"]

WORKDIR "/protos/AICore"
RUN npm ci && mkdir -p .data

CMD ["npm", "run", "rebuild"]
