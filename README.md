# Telegad — Ads Marketplace Mini App

MVP Telegram Mini App for an ads marketplace connecting channel owners and advertisers. See [PROJECT_PLAN.md](./PROJECT_PLAN.md) for the full roadmap.

## Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL
- Telegram bot token from [@BotFather](https://t.me/BotFather)

### Backend

```bash
cd backend
cp env.example .env
# Edit .env: set TELEGRAM_BOT_TOKEN, database credentials
npm install
npm run start:dev
```

API runs at `http://localhost:3000`.

### Frontend

```bash
cd frontend
npm install
# Set VITE_API_URL if backend is not at localhost:3000
npm run dev
```

Frontend runs at `http://localhost:5173`.

### Run as Telegram Mini App

1. Create a bot with @BotFather.
2. Set the Mini App URL: Bot Settings → Menu Button or use a `web_app` Inline Keyboard / Menu Button pointing to your deployed frontend URL.
3. For local testing: use [ngrok](https://ngrok.com/) or similar to expose `http://localhost:5173` and use that HTTPS URL in the bot.
4. Open the Mini App from Telegram; it will authenticate and show the user's name.

### API

| Method | Endpoint  | Auth                      | Description                    |
|--------|-----------|---------------------------|--------------------------------|
| GET    | /users/me | `X-Telegram-Init-Data`    | Create/update user, return it  |

## Env vars

- `TELEGRAM_BOT_TOKEN` — Bot token from BotFather
- `DATABASE_*` — PostgreSQL connection
- `VITE_API_URL` — Backend URL (frontend)
