# Railway Deployment Guide

Deploy 3 backend services + Redis + PostgreSQL on Railway.

## Prerequisites

- Railway account: https://railway.app
- GitHub repo connected to Railway
- Monad mainnet contract addresses (from `deployments/monad-mainnet-latest.json`)

## Step 1: Create Project

1. Go to Railway dashboard → **New Project**
2. Name: `shadowlend-backend`

## Step 2: Add PostgreSQL + Redis

1. **+ New** → **Database** → **PostgreSQL** → deploy
2. **+ New** → **Database** → **Redis** → deploy
3. Note the internal connection URLs (Railway auto-generates `DATABASE_URL` and `REDIS_URL`)

## Step 3: Deploy Relayer

1. **+ New** → **GitHub Repo** → select `privacy-focused-defi-lending`
2. **Settings** → **Root Directory**: `services/relayer`
3. **Variables** → add:

```
RELAYER_RPC_URL=https://rpc.monad.xyz
RELAYER_CHAIN_ID=143
RELAYER_PRIVATE_KEY=<relayer wallet private key>
RELAYER_PRIVACY_VAULT_ADDRESS=0xB8dE3f2Fc0495DDe19457f357dc498F64DfA9f02
RELAYER_RELAYER_CONTRACT_ADDRESS=0xf97C3be2C22C88aaaC5c2D348Ae2e3bA89EeE880
RELAYER_REDIS_URL=${{Redis.REDIS_URL}}
RELAYER_SANCTIONS_MODE=disabled
RELAYER_CIRCUIT_BREAKER_ENABLED=true
RELAYER_CB_MAX_RELAYS_PER_MINUTE=100
RELAYER_CB_MAX_LARGE_WITHDRAWALS_PER_HOUR=10
```

4. **Settings** → **Networking** → **Generate Domain** (gets `xxx.up.railway.app`)

## Step 4: Deploy Indexer

1. **+ New** → **GitHub Repo** → select same repo
2. **Settings** → **Root Directory**: `services/indexer`
3. **Variables** → add:

```
INDEXER_RPC_URL=https://rpc.monad.xyz
INDEXER_PRIVACY_VAULT_ADDRESS=0xB8dE3f2Fc0495DDe19457f357dc498F64DfA9f02
INDEXER_POSITION_MANAGER_ADDRESS=0xD4acc1Ae2729b381fbE22247F17A6790a2f7BE8d
INDEXER_DATABASE_URL=${{Postgres.DATABASE_URL}}
INDEXER_REDIS_URL=${{Redis.REDIS_URL}}
INDEXER_POLL_INTERVAL_SECONDS=5
INDEXER_BATCH_SIZE=1000
```

4. **Settings** → **Networking** → **Generate Domain**

## Step 5: Deploy Liquidation Bot

1. **+ New** → **GitHub Repo** → select same repo
2. **Settings** → **Root Directory**: `services/liquidation_bot`
3. **Variables** → add:

```
LIQUIDATION_RPC_URL=https://rpc.monad.xyz
LIQUIDATION_BOT_PRIVATE_KEY=<liquidation bot wallet private key>
LIQUIDATION_PRIVACY_VAULT_ADDRESS=0xB8dE3f2Fc0495DDe19457f357dc498F64DfA9f02
LIQUIDATION_RELAYER_URL=${{relayer.RAILWAY_PUBLIC_DOMAIN}}
LIQUIDATION_INDEXER_URL=${{indexer.RAILWAY_PUBLIC_DOMAIN}}
LIQUIDATION_ADAPTER_ADDRESSES={"0":"0xbEe91FEAA539E36AD477762942Bc5Ee9fb785571"}
LIQUIDATION_LIQUIDATION_PRIVATE_KEY=<ECIES private key for position decryption>
LIQUIDATION_AUTO_DISCOVER_POSITIONS=true
LIQUIDATION_POLL_INTERVAL_SECONDS=10
```

4. **Settings** → **Networking** → **Generate Domain** (optional — bot doesn't need public access)

## Step 6: Verify Deployment

Check health endpoints:

```bash
curl https://<relayer-domain>.up.railway.app/health
# {"status":"ok"}

curl https://<indexer-domain>.up.railway.app/health
# {"status":"ok"}

curl https://<liq-bot-domain>.up.railway.app/health
# {"status":"ok"}
```

## Step 7: Update Frontend

Update `frontend/.env.production` with Railway URLs:

```
VITE_RELAYER_URL=https://<relayer-domain>.up.railway.app
VITE_INDEXER_URL=https://<indexer-domain>.up.railway.app/graphql
```

Then redeploy frontend on Railway (or set these as Railway env vars).

## Railway Variable References

Railway supports `${{ServiceName.VAR}}` syntax to reference variables across services:

- `${{Postgres.DATABASE_URL}}` — PostgreSQL connection string
- `${{Redis.REDIS_URL}}` — Redis connection string
- `${{relayer.RAILWAY_PUBLIC_DOMAIN}}` — Relayer public URL

## Costs

- **Starter plan**: $5/month + usage (~$5-15/month for 3 services + 2 DBs)
- **Free trial**: 500 hours or $5 credit

## Troubleshooting

- **Build fails**: Check root directory is set correctly (`services/relayer`, not just `services`)
- **Service crashes**: Check logs in Railway dashboard → service → **Deployments** → **View Logs**
- **DB connection refused**: Ensure `${{Postgres.DATABASE_URL}}` uses `postgresql+asyncpg://` prefix (may need manual edit)
- **Redis connection**: Railway Redis URL format is `redis://default:password@host:port` — compatible with our config
