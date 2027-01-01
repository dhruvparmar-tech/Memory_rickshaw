# Build from the folder above: docker build -f server/Dockerfile -t memory-rickshaw-server .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY tsconfig.json ./
COPY src ./src
COPY server ./server
RUN npm run server:build

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/server/dist/server.js ./server.mjs
USER node
EXPOSE 8787
CMD ["node", "server.mjs"]
