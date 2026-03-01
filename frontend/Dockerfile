FROM node:20-slim AS build

# Install pnpm
RUN corepack enable && corepack prepare pnpm@9 --activate

WORKDIR /app

# Copy workspace config + lockfile first for layer caching
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY packages/sdk/package.json packages/sdk/
COPY packages/circuits/package.json packages/circuits/
COPY packages/react/package.json packages/react/
COPY packages/relayer-client/package.json packages/relayer-client/
COPY frontend/package.json frontend/

# Install all dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY packages/ packages/
COPY frontend/ frontend/
COPY docs/ docs/

# Build dependency packages first, then frontend (skip tsc, vite handles it)
RUN pnpm --filter @privacy-defi/core build && \
    pnpm --filter @privacy-defi/circuits build && \
    pnpm --filter @privacy-defi/relayer-client build && \
    pnpm --filter @privacy-defi/sdk build && \
    pnpm --filter @privacy-defi/react build && \
    cd frontend && npx vite build

# --- Production stage: serve static files ---
FROM node:20-slim AS production

RUN npm install -g serve

WORKDIR /app

# Copy built static files
COPY --from=build /app/frontend/dist ./dist

USER node

ENV PORT=3000
EXPOSE ${PORT}

CMD serve dist -l ${PORT} -s -c dist/serve.json
