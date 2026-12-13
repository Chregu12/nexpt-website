FROM node:22-alpine
ENV NODE_ENV=production DATA_DIR=/data HOST=127.0.0.1 PORT=2371
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY lib.js server.js cli.js ./
# Datenordner gehört dem unprivilegierten Benutzer, damit ein neues Volume beschreibbar ist
RUN mkdir -p /data && chown 10001:10001 /data && chmod 700 /data
USER 10001:10001
VOLUME /data
CMD ["node", "server.js"]
