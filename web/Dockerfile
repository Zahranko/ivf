# syntax=docker/dockerfile:1.7
# IVF web (Next.js): production image for the VPS (built by .github/workflows/deploy-web.yml).
# Standalone output: only the server and the node_modules it really uses ship.
# nginny-deploy runs it read-only with a small /tmp, as the "node" user.

FROM node:22-alpine AS deps
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /src
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /src/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS final
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0 \
    API_BASE_URL=https://ivfapi.alamalhospitaljo.com \
    WHATSAPP_INBOX_URL=https://whatsapp.alamalhospitaljo.com/inbox \
    TRUSTED_PROXY_HOPS=1
COPY --from=build /src/.next/standalone ./
COPY --from=build /src/.next/static ./.next/static
COPY --from=build /src/public ./public
# The root filesystem is read-only: Next's cache folder points into /tmp.
RUN rm -rf .next/cache && ln -s /tmp/next-cache .next/cache
EXPOSE 8080
USER node
CMD ["node", "server.js"]
