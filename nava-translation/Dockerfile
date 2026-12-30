FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi \
    && npm ci && npm run build \
    && mkdir /release && cp -r dist shared server package.json /release/ \
    && chmod -R a+rX /release

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 poppler-utils util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -m 700 -o node -g node /data
COPY --from=build /release /app
WORKDIR /app
USER node
ENV DATA_DIR=/data
EXPOSE 3000
CMD ["node", "server/index.mjs"]
