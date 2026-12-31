FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi \
    && npm ci && npm run build \
    && mkdir -p /release/node_modules && cp -r dist ssr-build shared server package.json /release/ \
    && cp -r node_modules/react node_modules/react-dom node_modules/scheduler node_modules/nodemailer /release/node_modules/ \
    && chmod -R a+rX /release

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-gi gir1.2-gdkpixbuf-2.0 librsvg2-common fonts-noto-core fonts-noto-cjk poppler-utils util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -m 700 -o node -g node /data
COPY --from=build /release /app
WORKDIR /app
USER node
ENV DATA_DIR=/data
EXPOSE 3000
CMD ["node", "server/index.mjs"]
