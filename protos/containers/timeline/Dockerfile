# protos/timeline: Timeline (API :5190, page :5191), run as on the Mac with npm run dev. Its plans and local assumptions
# live in the timeline-data volume. The seed quotes are real customers' and stay out of the image; Timeline reads the
# published quotes from Homebook's sandbox instead.
FROM localhost/protos/base

COPY --chown=node:node ["Timeline Alterego", "/protos/Timeline Alterego"]

WORKDIR "/protos/Timeline Alterego"
RUN npm --prefix server ci && npm --prefix web ci

CMD ["npm", "run", "dev"]
