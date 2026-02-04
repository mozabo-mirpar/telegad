# Telegad — Ads Marketplace Mini App

A **Telegram Mini App** that connects **channel owners** and **advertisers** for sponsored posts. Advertisers deposit USDT (via EVM/Depositron), request ads on channels, and channel owners approve and get paid. Funds are held in escrow until the ad is posted and verified.

**Repo:** [github.com/mozabo-mirpar/telegad](https://github.com/mozabo-mirpar/telegad) · **Demo bot:** [@telegad_manager_bot](https://t.me/telegad_manager_bot)

---

## What It Does

- **Channel owners** add their Telegram channels, set a post price, and receive ad requests. They approve or disapprove requests; when approved, the advertiser’s post is published to their channel by the bot. After the ad stays live for the agreed duration, the channel owner is paid from escrow.
- **Advertisers** create posts (by sending or forwarding messages to the bot), browse available channels, and send ad requests. They deposit USDT to a personal deposit address; the requested amount is reserved when a channel owner approves. When the ad is posted, the reserved amount is released (spent on the ad) and the channel owner is credited.

The app uses **Telegram initData** for authentication, **Depositron** for EVM deposit addresses and balance, and a **telegbot** service to post ads and verify they remain on the channel.

---

## Features

### Authentication & User

- **Seamless Telegram auth** — Users open the Mini App from Telegram; the app validates `initData` and creates or updates the user. No separate login.
- **Profile** — View account balance (deposited + ads payment − reserved − spent on ads − withdrawn), manage channels, and manage posts. **Click for details** on the balance opens the full funds view (transactions, withdraws, deposits).

### Balance & Funds

- **Balance** — Shown on Home and Profile. Formula: `totalDeposited + totalAddsPayment − totalReserved − totalSpentOnAds − totalWithdrawn`.
- **Click for details** (from Home or Profile balance) opens:
  - Balance summary
  - **Withdraw** and **Deposit** actions
  - **Transaction history** — All balance movements (reserved, reserved refund, ads payment, spent on ad, withdraw) in one list with type and amount
  - **Withdraw requests** — List of withdraws with status (pending, quoted, approved, sent, failed)
  - **Deposits** — List of on-chain deposits with “Refresh from Depositron” (throttled to once per 10 minutes)
- **Deposit** — User gets an EVM deposit address (Depositron). Deposits are tracked and `totalDeposited` is updated when the backend syncs with Depositron.
- **Withdraw** — User requests a withdrawal to an EVM address; backend processes via hot wallet (e.g. Base). Pending withdraws reduce available balance.

### Channels (Channel Owners)

- **Add channel** — Link a Telegram channel by username; add the bot as admin. Set post price (USDT) and ad duration (hours).
- **My channels** — List your channels with subscriber count, post price, and ad duration. Edit price/duration or delete. Channel info cannot be updated while an ad request is in progress (selection, approved, or posted but not yet paid).

### Posts (Advertisers)

- **Create post** — Send or forward a message to the bot; it appears as a post in the Mini App. Optionally schedule publish time.
- **My posts** — Shown on Profile: grid of posts and **Tap to see all posts** for the full list with Load more.
- **Post detail** — View post, schedule, and **Request ad** to pick a channel and send an ad request.

### Ad Requests

- **Advertiser flow** — Choose a channel from available channels, attach a post, and send a request. Amount is reserved from balance. You can cancel or delete while in “selection”. After the channel owner approves, the ad is posted by the bot; when the post is verified for the full duration, the reserved amount is spent and the channel owner is paid.
- **Channel owner flow** — **Requests for your channels** on Home lists incoming requests (selection or approved). Approve or disapprove. If approved, the bot posts the creative at the scheduled time; you are paid after verification.
- **Your requests** — List of ad requests you sent, with status and option to delete if still in selection.

### Backend Jobs

- **Ad posting** — Cron job picks approved ad requests that are due, sends the post to the channel via telegbot, records `postedAt` and content snapshot, releases reserve and credits the channel owner.
- **Ad payment verification** — Cron job checks that posted ads are still on the channel for the agreed duration and that content matches; then sets `paidAt`.
- **Withdraw processing** — Jobs move withdraws through pending → quoted → approved → sent (or failed) using EVM and Pluton APIs.

### Tech Stack

- **Backend**: NestJS, TypeScript, TypeORM, PostgreSQL
- **Frontend**: Vite, React, Tailwind CSS
- **Auth**: Telegram Mini App `initData` (HMAC-SHA256)
- **Deposits**: Depositron (EVM deposit addresses and status)
- **Withdraws**: Hot wallet (e.g. Base) + Pluton for quotes/bridge
- **Bot/Posting**: Separate telegbot service (Telegram API) for posting and channel checks

### Architecture (microservices)

- **telegbot** — Handles Telegram webhook and holds a Telegram session; receives posts from users, posts ads to channels, and reads channel messages for verification. Called by telegad-back.
- **telegad-back** — NestJS API: auth, users, channels, posts, ad requests, balance, deposits (Depositron client), withdraws (hot wallet + Pluton), cron jobs for ad posting and payment verification.
- **telegad-front** — Vite + React Mini App (Home, Profile; balance details, funds, posts, channels, ad requests). Served as the bot’s Mini App URL.
- **Depositron** — Separate project (our invention): per-user EVM deposit addresses, detection, and gas-optimized collection into a hot wallet (EIP‑7702 + Pluton). Used by telegad-back for deposits; code is not in this repo but see [depositron.md](./depositron.md). Future: TON, Solana, BTC, Tron.

Key decisions: simplicity first without sacrificing security (initData auth, escrow reserves, post-verification before payout). Future: TON hot wallet, then full decentralization (TON oracles if sufficient; otherwise Eigen Layer or Chainlink).

---

## Project Structure

```
telegad-back/
├── backend/          # NestJS API
│   └── src/
│       ├── ad-request/      # Ad request lifecycle, approval, posting jobs
│       ├── auth/            # Telegram initData validation, current user
│       ├── balance-transaction/  # Balance movement records
│       ├── deposit/         # Depositron fetch & store deposits
│       ├── depositron/       # Depositron API client
│       ├── evm/              # EVM transfers (withdraw)
│       ├── networks/         # Public networks/tokens (withdraw UI)
│       ├── pluton/           # Pluton API (quote, etc.)
│       ├── post/             # Posts (from telegbot webhook + CRUD)
│       ├── telegbot/         # Telegbot API client (post to channel, get message)
│       ├── user/             # User, balance, deposits, transactions, withdraws
│       ├── user-channel/     # Channel listings
│       └── withdraw/         # Withdraw requests & processing
├── frontend/         # Vite + React Mini App
│   └── src/
│       ├── App.tsx           # Tabs: Home, Profile; overlays: funds, all posts, post detail
│       ├── DepositModal.tsx
│       ├── WithdrawModal.tsx
│       ├── AddChannelModal.tsx / EditChannelModal.tsx
│       ├── CreatePostModal.tsx / PostDetailModal.tsx
│       └── services/api.ts
├── README.md         # This file
├── setup.md          # Setup and run instructions
├── depositron.md     # Depositron API and design (our invention)
└── PROJECT_PLAN.md   # Roadmap and phases
```

---

## Documentation

- **[setup.md](./setup.md)** — Prerequisites, environment variables, how to run the backend and frontend, and how to run the app as a Telegram Mini App.
- **[depositron.md](./depositron.md)** — Depositron: design, API (deposit addresses, wallet status), and why escrow ads are a great fit for testing it.
- **[PROJECT_PLAN.md](./PROJECT_PLAN.md)** — Roadmap, phases, and design decisions.

---

## Future work

- **TON support** — TON will be supported on both **Pluton** and **Depositron**. All current operations (deposits, withdraws, escrow, payouts) will be available on TON with a hot-wallet flow analogous to today’s EVM setup.
- **Decentralization** — In the forward season we will decentralize custody and execution:
  - **If TON oracles mature** and meet the specifications we have outlined, the full flow (escrow, verification, payouts) will be handled **completely on-chain on TON**.
  - **If TON oracles do not** provide what we need in time, decentralization will use **Eigen Layer** or **Chainlink** (or both) for attestations and execution, with the same goal of moving logic on-chain and reducing reliance on a single hot wallet.

**Known limitations:** TON does not yet have oracles that fit our use case in a simple way; we may rely on Eigen Layer (or Chainlink) for the decentralization path. Depositron will support EVM and TON (Solana, BTC, Tron in progress) so users can interact with multiple networks from one flow.

---

## AI-assisted development

Rough share of code written or shaped by AI (vibe coding / assistants): **frontend ~95%**; **telegbot and telegad-back ~50%** (time constraints); **Depositron ~10%** (mainly readme/docs — EIP‑7702 and core logic were implemented by hand because LLMs did not handle it correctly). See [setup.md](./setup.md) and [depositron.md](./depositron.md) for run and design details.

---

## License

Proprietary. See repository owner for terms.
