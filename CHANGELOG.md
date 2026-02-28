# Changelog

All notable changes to ShadowLend are documented in this file.

## [Unreleased]

### Added
- TheGraph subgraph for decentralized event indexing (B19)
  - 13 entity types, 22 event handlers across 4 contracts
  - Docker Compose for local Graph Node development
  - Matchstick-as tests (26 tests)
- SDK `SubgraphClient` with 8 query methods and dual-source fallback (B22)
- Frontend SEO: meta tags, OG/Twitter cards, robots.txt, sitemap.xml (B20, B22)
- Frontend performance: lazy-load wallet providers, Web Vitals monitoring (B21)
- Frontend accessibility: skip-to-content link, improved Error Boundary with retry (B21, B24)
- Frontend security: Content-Security-Policy header, cache-control headers (B20, B21)
- CI: TypeScript type-check, CodeQL security scanning, Dependabot (B25)
- Docker Compose: healthchecks on all services, restart policies (B25)
- GitHub community files: SECURITY.md, CONTRIBUTING.md, PR/issue templates (B25)

## [1.0.0] - 2026-02-26

### Added
- Monad mainnet deployment (chain 143) — 15 contracts
- Real ZK proof verification with Ultraplonk (5 circuit verifiers)
- UUPS upgradeable PrivacyVault + PositionManager with TimelockController (48h)
- Full UTXO lifecycle: deposit, borrow, repay, withdraw, liquidate
- Poseidon BN254 Merkle tree (depth 20, 1M+ leaves)
- ECIES encrypted note data (secp256k1 + AES-256-GCM)
- View key system (Ed25519 + ChaCha20-Poly1305) for voluntary compliance
- Fixed denomination sets (0.1/1/10/100 ETH)
- Hybrid on-chain/off-chain encrypted data storage
- Relayer for gasless meta-transactions (Celery + Redis)
- Indexer with GraphQL API (FastAPI + Strawberry + PostgreSQL)
- Liquidation bot with ECIES position discovery
- TypeScript SDK: core, circuits, relayer-client, sdk, react hooks
- React frontend with wallet connect (RainbowKit + wagmi)
- Prometheus + Grafana monitoring
- Security hardening: rate limiting, sanctions screening, circuit breaker
- 223 Foundry tests, 129 frontend tests, 83 SDK tests, 76 Python service tests
