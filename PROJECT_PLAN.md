# Telegad — Ads Marketplace Mini App — Project Plan

## Hackathon Overview

Build an MVP Telegram Mini App for an ads marketplace connecting channel owners and advertisers, using an escrow-style deal flow based on EVM chains (Depositron integration).

---

## Phase 0: Foundation (Current — MVP)

### Goals
- [x] Telegram seamless authentication (initData validation)
- [x] User entity (create if not exists, return on Mini App load)
- [x] Base entity pattern (from pluton/solver)
- [x] NestJS backend + Vite React Tailwind frontend

### Stack
- **Backend**: NestJS, TypeScript, TypeORM, PostgreSQL
- **Frontend**: Vite, React, Tailwind
- **Auth**: `Telegram.WebApp.initData` → HMAC-SHA256 validation → create/update user

---

## Phase 1: Marketplace Core

### 1.1 Channel Owner Listings
- Channel owner lists channel (username/id), sets pricing, adds bot as admin
- **Entity**: `ChannelListing` (channelId, ownerId, pricing, formats, botAdded, etc.)
- **Filters**: pricing, subscribers, views, language
- **Extra**: PR manager flow — fetch admins, re-check admin status on important ops

### 1.2 Advertiser Requests
- Advertiser creates campaign brief / request
- **Entity**: `CampaignRequest` (advertiserId, brief, budget, filters)
- Channel owners can apply to requests

### 1.3 Unified Workflow
- Both entry points converge into a single deal flow
- **Messaging**: Use Telegram text bot for negotiation — no in-app chat

---

## Phase 2: Verified Channel Stats (Telegram API)

- Fetch via Telegram Bot API / channel admin methods:
  - Subscribers
  - Average views / reach
  - Language charts
  - Telegram Premium stats
  - Other analytics exposed by Telegram

---

## Phase 3: Ad Formats and Pricing

- Free-form formats (MVP: post only)
- **Entity**: `AdFormatPrice` — channelId, format (post|forward|story|...), price
- Single channel can have multiple format prices

---

## Phase 4: Escrow Deal Flow (EVM via Depositron)

### Payment Flow
1. Advertiser deposits → Depositron creates deposit addresses (BSC, Arbitrum, Base)
2. Funds held by platform (receiver = hot wallet on Base, chainId 8453)
3. Auto-posting confirms delivery
4. Release to channel owner or refund

### Technical
- **Depositron**: POST `/v1/deposit-accounts?addressTypes=EVM` → per-user deposit addresses
- **Status**: GET `/v1/wallets/status?address=...&type=EVM` → `totalAmountOut`, deposits
- **Hot wallet**: Base chain, chainId 8453, coinType 8453
- Per-deal or per-user addresses; hot wallet for platform funds

### Lifecycle
- Auto-cancel / timeout if deal stalls (no activity for X time)
- Clear statuses: `draft` → `funded` → `creative_approved` → `posted` → `released` | `refunded` | `cancelled`

---

## Phase 5: Creative Approval Workflow

1. Advertiser submits brief / preferences
2. Channel owner accepts or rejects
3. If accepted: channel owner drafts post → submits for review
4. Advertiser approves or requests edits
5. Once approved → auto-publish at agreed time

---

## Phase 6: Auto-Posting

- Bot posts approved creative to channel
- Verify post exists, not deleted/edited
- Verify creative stays for agreed duration before releasing funds

---

## Key Decisions

| Area | Decision | Rationale |
|------|----------|-----------|
| Escrow | EVM (Depositron) instead of TON | Cost savings, existing infrastructure |
| Messaging | Text bot, not Mini App chat | Simpler, hackathon scope |
| Auth | initData validation, no JWT | Seamless Telegram auth, stateless |
| Entities | Extend BaseEntity | Consistency with pluton patterns |

---

## Known Limitations & Future

- TON integration deferred; EVM first
- PR manager / multi-admin flows are extras
- Filters and stats depend on Telegram API availability
- Full deployment: bot + Mini App URL + env vars (TELEGRAM_BOT_TOKEN, DB, etc.)
