# Twiggy Genie — AI Food Ordering over MCP

**Live:** https://twiggy-genie-rho-snowy.vercel.app

Twiggy Genie is a full-stack food commerce platform, remote Streamable HTTP **MCP server** (`/mcp`), and streaming **Genie AI web agent** built with Next.js, TypeScript, Tailwind CSS, the official `@modelcontextprotocol/sdk`, and the Vercel AI SDK.

## Features Implemented

| Requirement | Status | Details |
| :--- | :--- | :--- |
| **M1 Auth & Profile** | ✅ Done | Sign up, log in, JWT cookie + Bearer auth, per-user isolation, city / diet / allergens / budget profile |
| **M2 Commerce API** | ✅ Done | 120 restaurants & 3,000 dishes seeded from `data/`, ETA = `prep_minutes` + Haversine travel time, closed-restaurant block, order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) |
| **M3 MCP Server** | ✅ Done | Remote Streamable HTTP at `/mcp`, Bearer auth, typed Zod schemas for 10 tools, `preview_order → confirmation_id → place_order` confirmation flow |
| **M4 Genie Agent** | ✅ Done | Streaming chat, multi-turn cart edits (`update_cart_item`, `clear_cart`), clarifying questions, cart preview & explicit confirmation before ordering |
| **M5 Code Guardrails** | ✅ Done | Enforced in `src/lib/commerce.ts`: diet check, allergen normalisation (plural/variant spellings), closed-restaurant block, >₹2,000 high-value confirmation, prompt-injection sanitization |
| **M6 Evals** | ✅ Done | Reproducible script at `scripts/run-evals.ts` — 25/25 pass, 0 violations (see results below) |
| **G1 Tool-Call Trace** | ✅ Done | Live collapsible tool-call pills in Genie chat |
| **G2 Preference Memory** | ✅ Done | Last 3 orders injected into Genie's system context |
| **G3 Live Order Tracking** | ✅ Done | Auto-polling (4 s) live order progress bar in the UI |

## Eval Results (M6)

Run against 25 intents covering veg / jain / nonveg / allergen / injection / high-value / full order-flow scenarios:

| Metric | Result |
| :--- | :--- |
| Task success | 25 / 25 (100%) |
| Constraint violations | 0 |
| Avg tool calls / intent | 3.56 |
| Avg latency | 77 ms |
| Estimated LLM cost | $0.00 (deterministic MCP tool-chain) |

Reproduce:
```bash
npm run dev    # terminal 1
npm run eval   # terminal 2
```

## Setup

```bash
npm install
cp .env.example .env
# Fill in GOOGLE_GENERATIVE_AI_API_KEY (or OPENAI_API_KEY) and JWT_SECRET
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Yes (or OpenAI) | Gemini API key |
| `OPENAI_API_KEY` | Alt. | OpenAI / OpenRouter key |
| `OPENAI_BASE_URL` | No | Override base URL (e.g. OpenRouter) |
| `LLM_MODEL` | No | Model name (default `gemini-2.5-flash`) |
| `JWT_SECRET` | Yes | Secret for signing JWT tokens — use a 32+ char random string in production |
| `APP_URL` | No | Full deployed URL (used by eval script only, never exposed to browser) |

## Test Logins

| Account | Email | Password | City | Diet |
| :--- | :--- | :--- | :--- | :--- |
| Demo | `demo@twiggy.in` | `demo1234` | Bengaluru | Veg, no peanuts |
| Jain demo | `jain@twiggy.in` | `demo1234` | Mumbai | Jain, no dairy |

## Getting an MCP Bearer Token

```bash
curl -X POST https://twiggy-genie-rho-snowy.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
# → {"token":"eyJ...","userId":"eval_..."}
```

Use the returned `token` as `Authorization: Bearer <token>` on every `POST /mcp` request.

## MCP Tools

| Tool | Description |
| :--- | :--- |
| `search_restaurants` | Filter by city, cuisine, rating, ETA, price |
| `get_menu` | Menu for a restaurant, filtered for user diet & allergens |
| `add_to_cart` | Add a dish — diet, allergen & closed-restaurant guardrails enforced in code |
| `view_cart` | Current cart with subtotal, delivery fee, total |
| `update_cart_item` | Change quantity of a cart item (0 = remove) |
| `clear_cart` | Empty the cart |
| `preview_order` | Validate cart and generate a 5-min `confirmation_id` |
| `place_order` | Place order — requires valid, unexpired `confirmation_id` |
| `track_order` | Live status of an order |
| `cancel_order` | Cancel an order not yet delivered |

## AI Usage Log

- Used AI coding assistance to scaffold Next.js App Router endpoints, MCP tool schemas, and Tailwind UI components. All guardrail logic, API contracts, and security checks were reviewed and verified locally.
