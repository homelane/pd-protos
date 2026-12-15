# protos/module-analytics: Module Analytics (:5286). Plain Node, no installs. Reads the Nucleus dump as SKU Creator V2
# staged it, from the shared v2-data volume, read-only; makes its snapshot at start, then serves.
FROM localhost/protos/base

COPY --chown=node:node ["Module Analytics Alterego", "/protos/Module Analytics Alterego"]
WORKDIR "/protos/Module Analytics Alterego"
RUN mkdir -p .data

CMD ["sh", "-c", "npm run snapshot; npm start"]
