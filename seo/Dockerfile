FROM node:22-alpine
ENV NODE_ENV=production DATA_DIR=/data HOST=127.0.0.1 PORT=2372
WORKDIR /app
# keine Abhängigkeiten: nur Standardbibliothek
COPY package.json ./
COPY server.js cli.js ./
COPY lib ./lib
COPY connectors ./connectors
# Datenordner gehört dem unprivilegierten Benutzer, damit ein neues Volume beschreibbar ist
RUN mkdir -p /data/public && chown -R 10001:10001 /data && chmod 755 /data /data/public
USER 10001:10001
VOLUME /data
CMD ["node", "server.js"]
