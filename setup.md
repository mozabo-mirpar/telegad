# Telegad — Setup & Run Instructions

This guide covers prerequisites, environment setup, running the backend and frontend, and using the app as a Telegram Mini App.

---

## Prerequisites

- **Node.js** 18 or later
- **PostgreSQL** (e.g. 14+)
- **Telegram bot token** from [@BotFather](https://t.me/BotFather)
- (Optional) **Telegbot** service running — required for posting ads and channel checks. See “Telegbot” below if you run it separately.

---

## 1. Database

Create a PostgreSQL database for the app, e.g.:

```sql
CREATE DATABASE telegad;
```

Note the host, port, username, password, and database name for the backend `.env`.

---

## 2. Backend

### 2.1 Install and configure

```bash
cd backend
cp env.example .env
```

Edit `.env` and set at least:

| Variable | Description |
|---------|-------------|
| `PORT` | API port (default `3000`) |
| `DATABASE_HOST` | PostgreSQL host |
| `DATABASE_PORT` | PostgreSQL port |
| `DATABASE_USERNAME` | PostgreSQL user |
| `DATABASE_PASSWORD` | PostgreSQL password |
| `DATABASE_NAME` | Database name (e.g. `telegad`) |
| `TELEGRAM_BOT_TOKEN` | Bot token from BotFather |
| `FRONTEND_URL` | Frontend origin (e.g. `http://localhost:5173`) for CORS |

Optional but needed for full features:

| Variable | Description |
|---------|-------------|
| `DEPOSITRON_BASE_URL` | Depositron API (default `https://depositron.plutonlabs.xyz`) |
| `HOT_WALLET_PRIVATE_KEY` | Hot wallet private key (hex with `0x`) for withdraws |
| `DESTINATION_CHAIN_ID`, `DESTINATION_COIN_TYPE`, `DESTINATION_TOKEN_ADDRESS` | Destination chain/token (e.g. Base USDC) |
| `SOURCE_CHAIN_ID`, `SOURCE_COIN_TYPE`, `SOURCE_TOKEN_ADDRESS`, `SOURCE_CHAIN_RPC_URL` | Source chain for withdraw (e.g. Base) |
| `PLUTON_API_KEY`, `PLUTON_NETWORKS_URL`, `PLUTON_QUOTE_URL` | Pluton API for networks and quotes |
| `TELEGBOT_API_URL` | Telegbot service URL (e.g. `http://localhost:3001`) |
| `TELEGAD_WEBHOOK_SECRET` | Shared secret for telegbot webhook (incoming posts) |

### 2.2 Install and run

```bash
npm install
npm run start:dev
```

API runs at `http://localhost:3000` (or your `PORT`). Use `npm run build` then `npm run start:prod` for production.

### 2.3 Migrations

If you use TypeORM migrations, run them as per your project (e.g. `npm run migration:run`). Otherwise, ensure the DB schema is created (e.g. `synchronize: true` in dev only).

---

## 3. Frontend

### 3.1 Install and configure

```bash
cd frontend
cp env.example .env
```

Edit `.env`:

| Variable | Description |
|---------|-------------|
| `VITE_API_URL` | Backend API URL (e.g. `http://localhost:3000` for local dev) |
| `VITE_TELEGBOT_URL` | Telegbot base URL for post images (optional; e.g. `http://localhost:3001`) |

### 3.2 Run

```bash
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`. Use `npm run build` for a production build; serve the `dist/` output with any static host.

---

## 4. Run as Telegram Mini App

1. **Create a bot** with [@BotFather](https://t.me/BotFather) and get the token (used in backend `TELEGRAM_BOT_TOKEN`).

2. **Set the Mini App URL**  
   - Bot Settings → Menu Button, or  
   - Use a `web_app` Inline Keyboard / Menu Button that points to your **frontend URL**.

3. **Local testing**  
   - Expose the frontend with a public HTTPS URL (e.g. [ngrok](https://ngrok.com/): `ngrok http 5173`).  
   - Use that HTTPS URL as the Mini App URL in the bot.  
   - Backend must be reachable from the frontend; if the frontend is on ngrok, set `VITE_API_URL` to your backend’s public URL or ensure the frontend can call it.

4. **Production**  
   - Deploy backend and frontend to your hosts.  
   - Set `VITE_API_URL` (and `VITE_TELEGBOT_URL` if used) to the production URLs at **build time**.  
   - Set backend `FRONTEND_URL` to the production frontend origin for CORS.  
   - Configure the bot’s Menu Button or `web_app` link to the production frontend URL.

5. **Open the Mini App**  
   - In Telegram, open the bot and tap the Menu Button (or the link that opens the Mini App).  
   - The app will validate Telegram `initData`, create/update the user, and show Home (balance, create post, requests) or Profile (channels, posts, balance details).

---

## 5. Telegbot (optional but required for ads)

The **telegbot** service is a separate app that:

- Receives posts (e.g. via webhook) when users send or forward messages to the bot.
- Exposes an API used by the backend to post approved ads to channels and to fetch channel messages for verification.

If you run telegbot yourself:

1. Configure it with the same `TELEGRAM_BOT_TOKEN` and point its webhook/post endpoint at your backend if needed.
2. Set backend `TELEGBOT_API_URL` to the telegbot API base URL.
3. Set `TELEGAD_WEBHOOK_SECRET` in the backend to match the secret telegbot uses when sending posts to the backend.
4. Set frontend `VITE_TELEGBOT_URL` to the telegbot base URL so the Mini App can load post images.

---

## 6. Environment summary

**Backend (`.env` in `backend/`)**

- Required: `TELEGRAM_BOT_TOKEN`, `DATABASE_*`, `FRONTEND_URL`
- Deposits: `DEPOSITRON_BASE_URL` (and Depositron config if needed)
- Withdraws: `HOT_WALLET_PRIVATE_KEY`, `SOURCE_*`, `DESTINATION_*`, `PLUTON_*`
- Telegbot: `TELEGBOT_API_URL`, `TELEGAD_WEBHOOK_SECRET`

**Frontend (`.env` in `frontend/`)**

- `VITE_API_URL` — backend API URL (used at build time)
- `VITE_TELEGBOT_URL` — telegbot URL for images (optional)

---

## 7. Quick test (no Telegram)

- **Backend**: After `npm run start:dev`, open `http://localhost:3000` (or your PORT). Health/root might be unauthenticated; most routes require `X-Telegram-Init-Data` from a real Mini App.
- **Frontend**: After `npm run dev`, open `http://localhost:5173`. The app expects Telegram `initData`; without it you may see an auth error. Full flow is in Telegram via the Mini App.

---

## 8. Troubleshooting

- **“Authentication failed”** — Open the app from Telegram (Menu Button or `web_app` link). Don’t open the frontend URL directly in a browser unless your flow supports dev auth.
- **CORS errors** — Ensure backend `FRONTEND_URL` matches the origin of the page loading the app (including ngrok URL when testing).
- **Deposits not updating** — Backend syncs with Depositron on “Refresh balance” and when loading deposits with “Refresh from Depositron” (throttled to once per 10 minutes).
- **Ad not posting** — Check that telegbot is running, `TELEGBOT_API_URL` is set, the bot is admin in the channel, and the ad request is approved and due.

For more on what the app does and its features, see [README.md](./README.md).
