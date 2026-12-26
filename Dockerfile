# Build the web app and the rotation
FROM node:22-alpine AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Build PocketBase (version pinned in server/go.mod) with push messages and embedded time zones
FROM golang:1.27-alpine AS pocketbase
WORKDIR /src
COPY server/go.mod server/go.sum ./
RUN go mod download
COPY server/main.go ./
RUN CGO_ENABLED=0 go build -tags timetzdata -ldflags="-s -w" -o /pocketbase .

FROM alpine:3.22
RUN apk add --no-cache ca-certificates && adduser -D -u 1000 wg && install -d -o wg /data
COPY --from=pocketbase /pocketbase /usr/local/bin/pocketbase
COPY --from=web /src/dist /app/public
COPY --from=web /src/pocketbase/pb_hooks /app/pb_hooks
COPY --from=web /src/pocketbase/pb_migrations /app/pb_migrations
USER wg
VOLUME /data
EXPOSE 8090
CMD ["pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/data", "--publicDir=/app/public", "--hooksDir=/app/pb_hooks", "--migrationsDir=/app/pb_migrations"]
