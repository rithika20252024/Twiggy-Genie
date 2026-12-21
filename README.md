# Twiggy Genie — AI Food Ordering over MCP

Twiggy Genie is a full-stack food commerce platform, remote Streamable HTTP **MCP server** (`/mcp`), and streaming **Genie AI web agent** built with Next.js, TypeScript, Tailwind CSS, the official `@modelcontextprotocol/sdk`, and the Vercel AI SDK.

## Features Implemented

| Requirement | Status | Details |
| :--- | :--- | :--- |
| **M1 Auth & Profile** | Done | Sign up, log in, JWT cookie + Bearer auth, per-user isolation, city/diet/allergens/budget profile |
| **M2 Commerce API** | Done | 120 restaurants & 3,000 dishes seeded from `data/`, ETA = `prep_minutes` + Haversine travel time, closed-restaurant block, order lifecycle simulator (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) |
| **M3 MCP Server** | Done | Remote Streamable HTTP at `/mcp`, Bearer auth, typed Zod schemas for all 8 tools, `preview_order` → `confirmation_id` → `place_order` |
| **M4 Genie Agent** | Done | Streaming chat, multi-turn cart edits, clarifying questions, cart preview & explicit confirmation before ordering |
| **M5 Code Guardrails** | Done | Enforced in `src/lib/commerce.ts` (diet, allergens, closed restaurants, >₹2,000 high-value confirmation, prompt-injection sanitization) |
| **M6 Evals** | Done | Reproducible script at `scripts/run-evals.ts` |
| **G1 Tool-Call Trace** | Done | Live collapsible tool-call pills in Genie chat |
| **G2 Preference Memory** | Done | Past orders injected into Genie's system context |
| **G3 Live Order Tracking** | Done | Auto-polling live order progress bar in the UI |

## Setup

```bash
npm install
cp .env.example .env
# Add your GOOGLE_GENERATIVE_AI_API_KEY (or OPENAI_API_KEY) in .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Test Logins

- **Veg · Bengaluru**: `demo@twiggy.in` / `demo1234`
- **Jain · Mumbai**: `jain@twiggy.in` / `demo1234`

## Getting an Eval / MCP Bearer Token

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Use the returned `token` as `Authorization: Bearer <token>` against `POST /mcp`.

## Running Evals

Start the dev server (`npm run dev`), then in another terminal:

```bash
npm run eval
```

## AI Usage Log

- Used AI coding assistance to scaffold Next.js App Router endpoints, MCP tool schemas, and Tailwind UI components, with all guardrail logic and API contracts verified locally.
