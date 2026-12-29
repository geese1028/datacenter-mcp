FROM node:24-slim
WORKDIR /app
COPY plugins/dcfg-field-tools/server/ ./server/
COPY LICENSE ./LICENSE
USER node
ENTRYPOINT ["node", "server/index.mjs"]
