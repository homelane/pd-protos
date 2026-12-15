# protos/ai-showcase: the AI showcase (:5250). Built on protos/spacecraft because it runs SpaceCraft's design engine and
# reads the catalogue through the plan lab's catalogue reader, in its own process. It writes journey 10's snags and
# photos to Homebook's sandbox on 127.0.0.1:5280, as on the Mac. Claude's key is mounted read-only at run time.
FROM localhost/protos/spacecraft

COPY --chown=node:node ["AI Showcase Alterego", "/protos/AI Showcase Alterego"]

WORKDIR "/protos/AI Showcase Alterego"
RUN npm ci

CMD ["npm", "start"]
