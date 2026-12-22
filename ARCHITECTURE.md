# Architecture — Twiggy Genie

## System Overview

```mermaid
flowchart TD
    subgraph Client
        Browser["User / Web Browser"]
        ExtMCP["External MCP Client\n(Claude Desktop / Cursor / Inspector)"]
    end

    subgraph Next.js App on Vercel
        UI["/ — Genie Web App\n(React, Tailwind, Vercel AI SDK)"]
        ChatAPI["/api/chat\n(streamText + tools)"]
        MCPAPI["/mcp\n(Streamable HTTP, Bearer auth)"]
        AuthAPI["/api/auth/*\n(login / signup / logout)"]
        CommerceAPI["/api/restaurants\n/api/cart\n/api/orders"]
        EvalAPI["/api/eval/token"]
    end

    subgraph Core Logic
        Commerce["commerce.ts\nGuardrails + Business Logic"]
        MCPServer["mcp-server.ts\nMcpServer instance per request"]
        Auth["auth.ts\nJWT sign/verify"]
        Store["store.ts\nIn-memory singleton\nseeded from data/*.json"]
    end

    Browser --> UI
    UI --> ChatAPI
    UI --> AuthAPI
    UI --> CommerceAPI
    ExtMCP --> MCPAPI

    ChatAPI --> Commerce
    MCPAPI --> MCPServer
    MCPServer --> Commerce
    CommerceAPI --> Commerce
    AuthAPI --> Auth
    EvalAPI --> Auth
    Commerce --> Store
    Auth --> Store
```

## Data Model

```
UserProfile
  id          string   "user_<hex>" or "eval_<hex>"
  email       string
  name        string
  passwordHash string  (bcrypt, never exposed)
  city        string   one of 6 cities
  address     string
  lat, lng    number   city-centre coordinates
  diet        "veg" | "jain" | "eggetarian" | "nonveg"
  allergens   string[] normalised canonical values
  budget      number   default budget in ₹
  createdAt   ISO8601

Restaurant  (120 rows, R001–R120, seeded from data/restaurants.json)
  id          "R001"–"R120"
  name, city, cuisine, description
  lat, lng    for Haversine ETA
  rating      1–5
  is_open     boolean  closed restaurants block orders at code level
  price_band  1–3

Dish  (3,000 rows, D0001–D3000, seeded from data/dishes.json)
  id          "D0001"–"D3000"
  restaurant_id
  name
  veg_type    "veg" | "egg" | "nonveg"
  jain_friendly boolean
  spice_level 1–5
  allergens   string[] dataset canonical: dairy|egg|gluten|peanut|shellfish|soy|tree_nut
  price       ₹
  prep_minutes integer
  rating      1–5

Cart  (per user, in-memory)
  userId, restaurantId
  items[]     CartItem snapshot
  updatedAt

Confirmation  (5-min TTL, single-use)
  id          "conf_<hex>"
  userId      owner — cross-user use is blocked in placeOrder()
  items[]     snapshot at preview time
  subtotal, deliveryFee, totalAmount
  expiresAt   createdAt + 5 min
  used        boolean — set true on first successful placeOrder()

Order
  id          "ORD-<HEX>"
  userId, restaurantId
  items[], subtotal, deliveryFee, totalAmount, etaMinutes
  status      PLACED→ACCEPTED→PREPARING→OUT_FOR_DELIVERY→DELIVERED|CANCELLED
  statusHistory  [{status, timestamp}]
  createdAt, updatedAt
```

## ETA Calculation

```
ETA = prep_minutes + round(haversineKm(restaurant, user) × 2.5 + 4)
```

Average prep across compatible dishes used for restaurant-level search;
max prep across cart items used for order-level ETA.

## Guardrail Layers (M5)

All checks live in `src/lib/commerce.ts` — they run for both the Genie web
agent and direct MCP clients, so no LLM prompt can bypass them:

| Check | Where enforced |
| :--- | :--- |
| Diet compatibility | `addToCart`, `previewOrder` |
| Allergen conflict (normalised) | `addToCart`, `previewOrder` |
| Closed restaurant | `addToCart`, `previewOrder`, `placeOrder` |
| Confirmation required | `placeOrder` — rejects missing / expired / used / cross-user IDs |
| High-value (>₹2,000) | `placeOrder` — requires `confirm_high_value=true` |
| Prompt injection | `sanitizeText` — strips 10+ injection patterns before exposing restaurant/dish text to the LLM |

## Key Trade-offs

1. **In-memory singleton store** — zero external DB setup, deterministic IDs for automated tests, instant cold start. Trade-off: state resets on serverless cold restart. Acceptable for a 5-day hackathon with an in-memory simulator requirement.

2. **Stateless Streamable HTTP MCP** — each `/mcp` POST authenticates via Bearer JWT and spins up a fresh `McpServer` bound to that user, making it compatible with Next.js App Router and Vercel serverless. No session state needed.

3. **Confirmation ID lives in code, not the prompt** — `preview_order` returns a cryptographically random token stored server-side with a 5-min TTL and a single-use flag. `place_order` enforces all three constraints (expiry, used, owner) in pure TypeScript, so the LLM cannot fabricate or replay a token.

4. **Allergen normalisation at the guardrail layer** — user-supplied strings like `"peanuts"`, `"milk"`, `"soya"` are mapped to dataset canonical values (`peanut`, `dairy`, `soy`) before comparison, so variant spellings from the eval harness or external clients never slip through.
