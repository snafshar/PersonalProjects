FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html ./
COPY public public
COPY src src
COPY shared shared
RUN npm run build

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 poppler-utils util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -m 700 -o node -g node /data
WORKDIR /app
COPY --from=build /app/dist dist
COPY server server
COPY shared shared
COPY package.json ./
USER node
ENV DATA_DIR=/data
EXPOSE 3000
CMD ["node", "server/index.mjs"]
