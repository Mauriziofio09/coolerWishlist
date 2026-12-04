FROM node:26-slim AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build

FROM node:26-slim AS server
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server ./

FROM node:26-slim
ENV NODE_ENV=production DATA_DIR=/data
WORKDIR /app/server
COPY --from=server /app/server ./
COPY --from=client /app/client/dist/client/browser /app/client/dist/client/browser
# Only with PLAYWRIGHT=true: headless Chromium, several hundred MB.
ARG PLAYWRIGHT=false
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN if [ "$PLAYWRIGHT" = "true" ]; then npx playwright-core install --with-deps --only-shell chromium; fi
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3090
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3090/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "src/index.ts"]
