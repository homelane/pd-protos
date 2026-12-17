# protos/website: the AEO website, run as on the Mac with Astro's dev server: HomeLane on :5201 (npm run dev) and,
# from the same image, DesignCafe on :5202 (npm run dev:dc, from web-dc, which borrows web's installs through a link).
# Leads and site data live in volumes; web/.env (the assistant's Claude key) is passed in at run time, never built in.
FROM localhost/protos/base

COPY --chown=node:node ["AEO Web Alterego/web", "/protos/AEO Web Alterego/web"]
COPY --chown=node:node ["AEO Web Alterego/web-dc", "/protos/AEO Web Alterego/web-dc"]

WORKDIR "/protos/AEO Web Alterego/web"
RUN npm ci && ln -sfn ../web/node_modules ../web-dc/node_modules && mkdir -p .data .data-dc

CMD ["npm", "run", "dev"]
