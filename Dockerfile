# ISO Insight — UI (Vite + React). Multi-stage:
#   1. build  → compile the SPA to static assets (dist/)
#   2. serve  → nginx serves dist/ and reverse-proxies /agent (+ /health)
#               to the backend on the shared compose network.
#
# The client only ever uses relative URLs; nginx is the production stand-in
# for the Vite dev proxy (same-origin, no CORS) — see nginx/default.conf.

# ── 1. Build ────────────────────────────────────────────────────────────
# Node 25 (glibc) satisfies Vite 8. glibc is used (not alpine/musl) so the
# native build deps (rolldown / lightningcss) always resolve a prebuilt
# binary from the committed lockfile. Keep ALL platform-optional entries in
# package-lock.json: npm 11 (Node >= 25) fails `npm ci` if any of them is
# missing, even for platforms this build never installs for.
# This stage is throwaway — only dist/ is copied out.
FROM node:25-slim AS build
WORKDIR /app

# Install deps first so the layer is cached until the lockfile changes.
# Full install (incl. devDeps): the build runs tsc + vite.
COPY package.json package-lock.json ./
RUN npm ci

# Source + build → /app/dist (Vite default outDir). .dockerignore keeps
# node_modules / dist / .git / .env out of the context.
COPY . .
RUN npm run build

# ── 2. Serve ────────────────────────────────────────────────────────────
FROM nginx:stable-alpine

# Keep the base image's packages (nginx, libssl, ...) current: the published
# image can lag the rolling Alpine repo, and the CI Trivy scan fails on
# HIGH/CRITICAL CVEs that already have fixes available.
RUN apk upgrade --no-cache

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/security-headers.conf

EXPOSE 80
