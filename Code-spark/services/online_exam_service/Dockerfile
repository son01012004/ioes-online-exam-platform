FROM node:22-alpine AS builder

# v1.2-secfix: nâng npm (bundled deps đã vá: brace-expansion/cross-spawn) cho bước cài đặt
RUN apk upgrade --no-cache \
    && npm install -g --no-audit --no-fund npm@12.2.3

WORKDIR /app
COPY online_exam_service/package.json online_exam_service/package-lock.json ./
COPY common-node /common-node
RUN npm install --omit=dev --no-audit --no-fund --install-links
COPY online_exam_service/server.js ./
COPY online_exam_service/src ./src
COPY online_exam_service/contracts ./contracts
COPY online_exam_service/scripts ./scripts

FROM node:22-alpine

# v1.2-secfix: vá gói OS (BusyBox r9 -> r13); runtime không cần npm nên gỡ bundled npm
# (loại các finding tar/promzard của npm bundled khỏi image chạy thật)
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/npm-cli.js

WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/server.js ./server.js
COPY --from=builder /app/src ./src
COPY --from=builder /app/contracts ./contracts
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /common-node /common-node

EXPOSE 9004
CMD ["node", "server.js"]
