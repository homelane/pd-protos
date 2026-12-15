# protos/customer-360: Customer 360 (:5230). It stands alone and has no installs; its synthetic book of customers is
# made here with npm run generate (journey 10 from the copy kept in seed/), and kept in the c360-data volume.
# Claude's key (~/.protos/claude.env) is mounted read-only at run time.
FROM localhost/protos/base

COPY --chown=node:node ["Customer 360 Alterego", "/protos/Customer 360 Alterego"]

WORKDIR "/protos/Customer 360 Alterego"
RUN npm run generate

CMD ["npm", "start"]
