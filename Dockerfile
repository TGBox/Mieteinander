# Build the web app and the rotation
FROM node:22-alpine AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Build a pinned PocketBase from the official Go module (with embedded time zones)
FROM golang:1.27-alpine AS pocketbase
ARG POCKETBASE_VERSION=0.43.3
RUN CGO_ENABLED=0 go install -tags timetzdata -ldflags="-s -w" ganigeorgiev.com/pocketbase/pocketbase/examples/base@v${POCKETBASE_VERSION}

FROM alpine:3.22
RUN adduser -D -u 1000 wg && install -d -o wg /data
COPY --from=pocketbase /go/bin/base /usr/local/bin/pocketbase
COPY --from=web /src/dist /app/public
COPY --from=web /src/pocketbase/pb_hooks /app/pb_hooks
COPY --from=web /src/pocketbase/pb_migrations /app/pb_migrations
USER wg
VOLUME /data
EXPOSE 8090
CMD ["pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/data", "--publicDir=/app/public", "--hooksDir=/app/pb_hooks", "--migrationsDir=/app/pb_migrations", "--automigrate=false", "--hooksWatch=false"]
