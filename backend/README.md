# FileMaster Pro — Unified Backend, Telegram Bot & Deployment Guide

## Architecture
- **Website (React + Vite)** and **Telegram Bot** share one unified REST API (`/api/*` and `/api/v1/*`).
- **Node/Express API (`server/apiApp.ts`)** runs both locally/Docker (`server.ts`) and on **Vercel** (`api/index.ts` + `vercel.json`).
- **PostgreSQL migration** (`backend/migrations/001_initial_schema.sql`) includes all required tables, constraints, indexes, and RLS policies.
- **Admin Panel (`Ctrl + Shift + A`)**: Passcode-only access verified strictly on the server via `ADMIN_PASSCODE` (or one-time `scrypt` hashed setup on first launch if unset).

## Environment Variables
Configure in AI Studio Secrets, Vercel Project Settings, or `.env`:
- `ADMIN_PASSCODE` — Admin panel passcode (e.g. set your chosen secret code).
- `TELEGRAM_BOT_TOKEN` — From `@BotFather`.
- `TELEGRAM_BOT_USERNAME` — Bot username without `@`.
- `TELEGRAM_WEBHOOK_SECRET` — Random secret validated via `X-Telegram-Bot-Api-Secret-Token`.
- `SUPER_ADMIN_TELEGRAM_ID` — Numeric Telegram user ID for Super Admin elevation on verified link.
- `DATABASE_URL` — Optional PostgreSQL / Supabase connection string.
- `REDIS_URL` — Optional Redis URL for distributed queue deployments.

## Local / Docker Startup
```bash
docker compose -f backend/docker-compose.yml up --build
```

## Vercel Deployment
1. Push repository to GitHub and import into Vercel.
2. Set `ADMIN_PASSCODE`, `TELEGRAM_BOT_TOKEN`, and `TELEGRAM_WEBHOOK_SECRET` in Vercel Environment Variables.
3. Deploy — `vercel.json` automatically builds `dist/` and routes `/api/*` and `/health` to `api/index.ts`.
*(Note: Vercel serverless functions have ephemeral `/tmp` storage and do not bundle native `ffmpeg`; connect an external `DATABASE_URL` + Docker worker host for persistent multi-user media transcoding.)*

## Automated API Tests
```bash
node backend/tests/test_api_smoke.mjs
```
