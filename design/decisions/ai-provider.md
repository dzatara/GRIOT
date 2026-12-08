# Decision: AI provider and budget for the organiser proxy

Scope: the "Assisted" privacy level (T16 cloud engine, T17 proxy). Basic level is
on-device and costs nothing; Your-own-AI is the user's bill, not ours.

## What the organiser actually sends

Per call the proxy posts roughly 1,200 input tokens (system prompt + schema + user text)
and receives roughly 300 output tokens (strict JSON). Two calls per day per active device,
capped at 2 by the proxy. That is ~60 calls, ~90k tokens per user per month.

## Price per 1,000 monthly-active users

Measured against live OpenRouter list prices on 7 December 2026, at the call profile above.

| Model | $/M in | $/M out | USD / user / month | USD per 1,000 MAU / month |
|---|---|---|---|---|
| z-ai/glm-5.3-flash | 0.036 | 0.081 | 0.0040 | **4.03** |
| deepseek/deepseek-v4-flash | 0.090 | 0.180 | 0.0097 | 9.72 |
| deepseek/deepseek-v4.1-flash | 0.050 | 0.480 | 0.0123 | 12.26 |
| xiaomi/mimo-v2.6-flash | 0.140 | 0.280 | 0.0151 | 15.12 |
| anthropic/claude-haiku-5.5 | 0.100 | 0.500 | 0.0162 | 16.20 |
| google/gemini-3.1-flash-lite | 0.250 | 1.500 | 0.0450 | 45.00 |
| google/gemini-3.5-flash-lite | 0.300 | 2.500 | 0.0666 | 66.60 |
| moonshotai/kimi-k3.1-pro | 0.253 | 8.100 | 0.1640 | 164.02 |

## Recommendation

**Default organiser: `deepseek/deepseek-v4.1-flash`** (~USD 12 per 1,000 monthly active users).
Reason: strong at strict-JSON extraction, fast enough for a two-minute ritual, and its
output token price is 6x lower than Kimi's, which is where the cost actually lands.

**Cheap fallback: `z-ai/glm-5.3-flash`** (USD 4/1k MAU). Use it as the second entry in the
proxy's model list, not the default: in the T00 bake-off it was an order of magnitude
slower per token than the other candidates, which is the one thing this product cannot
afford inside a two-minute flow. Re-measure before switching.

**Do not build against a premium model.** At 1,000 MAU the difference between DeepSeek and
Claude Haiku is USD 4/month — noise — but at 100,000 MAU it is USD 400/month against a
USD 40–50/year price point. Pick for cost-per-accepted-entry from day one.

## Budget controls to implement at T17 (not optional at a slim budget)

1. **Per-device cap of 2 cloud organise calls per day**, enforced server-side with a
   token stored in `expo-secure-store` (survives reinstall, unlike async storage).
2. **Per-IP ceiling** — e.g. 400 calls/day per IP — so a script cannot farm device tokens.
3. **Monthly spend ceiling** on the provider account, set to **USD 10 for beta**, with a
   warning email at 70%. When the ceiling is hit the proxy returns the cap response and
   the client falls back to the Basic engine; nothing user-facing breaks.
4. **Cost per active user** written to a small dashboard from day one (calls × list price).

## Funding status — blocking

The OpenRouter account on this machine returned `402 Insufficient credits` for every paid
model tested, and the Google key is depleted. Nothing in this recommendation can be
exercised until the account is funded. A USD 10 top-up covers the entire beta at
2,000 daily calls; without it, T16/T17 can be written and unit-tested against a mock
proxy but never verified against a real provider.

## Alternative if USD 10 is not available

NVIDIA NIM has a working key with a free tier and serves `nvidia/nemotron-3-ultra-550b-a55b`
at usable latency. It is fine for development and for the T15/T16 golden set, but it is a
free tier with no SLA and no data-processing agreement suitable for a paid tier — use it for
development only, and switch the proxy's model id through config (the contract does not change).
