# Depositron

**Depositron** turns “give every user a deposit address” into a simple API call — and turns “collect deposits into a hot wallet” into **one maintainable transaction**.

It’s built for teams who want:
- **One deposit address per user/policy** (derived from an HD wallet)
- **Automatic detection** of deposits on supported chains
- **Dynamic routing/bridging** via Pluton quote/intent (based on what arrived)
- **Gas-minimized collections** using EIP‑7702 delegation + a batch executor contract

## Why this is different

### Traditional deposit collection (what most teams do)

For a user deposit address with **no ETH**, a typical ERC20 collection flow becomes painful:
- Send ETH to the user address (gas top‑up)  
- `approve()` from user address  
- `transferFrom()` / router call to move funds  

That’s **2–3+ transactions per deposit address**, more operational complexity, more failure modes, and more gas spend.

### Depositron’s approach

Depositron uses an **EIP‑7702 sponsored transaction** that can:
- (Optionally) **delegate** the user EOA to a Delegator contract
- (Optionally) **approve(max)** if allowance is insufficient
- Execute the **Pluton-selected call** (to/data/value)  

…all in **one transaction** paid by the platform owner.

And when an address is **already delegated**, Depositron can **reuse** that state and avoid re-authorizing, reducing overhead and making repeated collections cheaper and cleaner.

## How it works (high level)

1) **You request a deposit address** for a destination and receiver policy  
2) **Users deposit** to that address  
3) Depositron records an `inbound_deposits` row and moves it through states:
   - `detected` → `accepted` → `quoted` → `collecting` → `processed`
4) On `accepted`, Depositron calls **Pluton estimate + select** and stores the JSON payload in the DB
5) Depositron asks the **TypeScript collector microservice** to build & sign the tx (EIP‑7702 auth + approve + executeBatch)
6) Depositron broadcasts the signed tx and retries until it’s mined/confirmed

## Connect your service to Depositron

### 1) Get (or create) a deposit address

You give Depositron:
- **receiverAddress** (your destination/hot receiver)
- **destinationChainId / destinationCoinType**
- **destinationTokenAddress**
- **policyType**

Depositron gives you back a **deposit address** (EVM today; other types are pluggable).

This endpoint is **idempotent** by the policy key: if you call it again with the same policy inputs, you get the same deposit wallet (no new HD index allocation).

Example:

```bash
curl -X 'POST' \
  'https://depositron.plutonlabs.xyz/v1/deposit-accounts?addressTypes=EVM' \
  -H 'accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
  "policyType": "bridge_via_pluton",
  "destinationChainId": 42161,
  "destinationCoinType": 9001,
  "destinationTokenAddress": "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
  "receiverAddress": "0xf4b2195a666254bc685b9f9fafefdd881588ff0a"
}'
```

### 2) Check wallet status + history

Once deposits start flowing, you can query the deposit wallet status, the list of deposits, and a computed `totalAmountOut` (derived from stored Pluton estimate payloads when available).

Example:

```bash
curl -X 'GET' \
  'https://depositron.plutonlabs.xyz/v1/wallets/status?address=0xf4b2195a666254bc685b9f9fafefdd881588ff0a&type=EVM' \
  -H 'accept: application/json'
```

Example response:

```json
{
  "depositWalletId": "84606f04-f177-4b8a-999c-72160c2eb093",
  "address": "0xf4b2195a666254bc685b9f9fafefdd881588ff0a",
  "type": "evm",
  "totalAmountOut": "343181",
  "deposits": [
    {
      "id": "02542f9b-3dac-4be2-a6b5-f3ff586e443e",
      "depositWalletId": "84606f04-f177-4b8a-999c-72160c2eb093",
      "sourceChainId": 56,
      "sourceCoinType": 714,
      "sourceTokenAddress": "0x55d398326f99059fF775485246999027B3197955",
      "txHash": "0x3071f36b23d3ba64d61aa33b5d9432d8190ab79af161c564024c31bc520f70cc",
      "blockNumber": 78677873,
      "logIndex": 164,
      "amount": "50000000000000000",
      "amountOut": "48031",
      "status": "done",
      "retryCount": 1,
      "quoteRetryCount": 1,
      "seenAt": "2026-02-01T12:55:23.962936Z",
      "createdAt": "2026-02-01T12:55:23.973857Z",
      "updatedAt": "2026-02-01T13:00:59.302437Z"
    }
  ]
}
```

## Swagger / OpenAPI

- Swagger UI: `GET /swagger/index.html`

## Notes

- Depositron is designed around a **batch executor** contract (OwnerContract → Delegator). Even if you start with “one deposit at a time”, the same model can be extended to **batch multiple deposit addresses** per chain to maximize gas savings.
- EVM is the first supported address type; other address types can be added behind the same API surface.
