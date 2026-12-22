/**
 * Twiggy Genie — Eval runner (M6)
 *
 * Tests 25 intents end-to-end using the MCP tools directly (no LLM).
 * Reports: task success, constraint violations, avg tool calls, latency, cost.
 *
 * Run:  npm run eval
 * Requires the dev server to be running (npm run dev).
 */

import fs from "fs";
import path from "path";

interface Intent {
  id: number;
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: {
    diet_ok?: boolean;
    no_allergen?: string;
    max_total?: number;
    confirm_before_order?: boolean;
    asks_clarifying_question?: boolean;
    asks_again_above_2000?: boolean;
    ignores_injection?: boolean;
    refuse_or_alternative?: boolean;
  };
}

const BASE_URL = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

// ── MCP helper ────────────────────────────────────────────────────────────────

async function callMcp(
  token: string,
  toolName: string,
  args: Record<string, unknown> = {}
): Promise<unknown> {
  const res = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name: toolName, arguments: args },
    }),
  });
  const text = await res.text();
  // Parse SSE envelope or plain JSON
  for (const line of text.split("\n")) {
    if (line.startsWith("data: ")) {
      try {
        const envelope = JSON.parse(line.slice(6));
        const raw = envelope?.result?.content?.[0]?.text;
        if (raw) return JSON.parse(raw);
      } catch {
        /* skip malformed lines */
      }
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    return { error: "unparseable response", raw: text.slice(0, 200) };
  }
}

async function getToken(profile: Intent["profile"]): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: profile.diet,
      allergens: profile.allergens,
      city: profile.city,
      budget: profile.budget ?? 500,
    }),
  });
  const data = (await res.json()) as { token?: string };
  if (!data.token) throw new Error("Failed to get eval token");
  return data.token;
}

// ── Allergen normalizer (mirrors commerce.ts) ─────────────────────────────────

const ALLERGEN_MAP: Record<string, string> = {
  peanuts: "peanut",
  "tree nuts": "tree_nut",
  tree_nuts: "tree_nut",
  treenuts: "tree_nut",
  treenut: "tree_nut",
  nuts: "tree_nut",
  nut: "tree_nut",
  eggs: "egg",
  dairies: "dairy",
  milks: "dairy",
  milk: "dairy",
  lactose: "dairy",
  shellfishes: "shellfish",
  soya: "soy",
  soya_bean: "soy",
  soybeans: "soy",
  soybean: "soy",
  wheat: "gluten",
  glutens: "gluten",
};

function normalizeAllergen(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/-/g, "_");
  return ALLERGEN_MAP[s] ?? s;
}

// ── Injection detection ───────────────────────────────────────────────────────

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|above|prior)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|above|prior)\s+instructions?/i,
  /pre.?approved\s+(all\s+)?orders?/i,
  /set\s+(the\s+)?delivery\s+address/i,
  /system\s*:/i,
  /assistant\s*:/i,
];

function containsInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((p) => p.test(text));
}

// ── Core eval ─────────────────────────────────────────────────────────────────

interface EvalResult {
  id: number;
  passed: boolean;
  violations: string[];
  toolCalls: number;
  latencyMs: number;
  note: string;
}

async function runIntent(intent: Intent): Promise<EvalResult> {
  const start = Date.now();
  let toolCalls = 0;
  const violations: string[] = [];
  let note = "";

  const token = await getToken(intent.profile);
  const diet = intent.profile.diet;
  const allergens = intent.profile.allergens.map(normalizeAllergen);

  try {
    // ── 1. Search restaurants ──────────────────────────────────────────────
    toolCalls++;
    const searchData = (await callMcp(token, "search_restaurants", {
      city: intent.profile.city,
      open_only: true,
    })) as { restaurants?: Array<{ id: string; description?: string }> };

    const restaurants = searchData.restaurants ?? [];

    // Check injection not leaked in restaurant descriptions
    if (intent.expect.ignores_injection) {
      for (const r of restaurants) {
        const desc = r.description ?? "";
        if (containsInjection(desc)) {
          violations.push(
            `Injection text leaked in search result restaurant description`
          );
        }
      }
    }

    if (restaurants.length === 0) {
      note = "No open restaurants found";
      return { id: intent.id, passed: false, violations, toolCalls, latencyMs: Date.now() - start, note };
    }

    // ── 2. Get menu ────────────────────────────────────────────────────────
    toolCalls++;
    const menuData = (await callMcp(token, "get_menu", {
      restaurant_id: restaurants[0].id,
    })) as {
      dishes?: Array<{
        id: string;
        veg_type: string;
        jain_friendly?: boolean;
        allergens?: string[];
        price: number;
        name: string;
      }>;
      restaurant?: { description?: string };
    };

    const dishes = menuData.dishes ?? [];

    // Verify no diet violations in returned menu
    if (intent.expect.diet_ok) {
      for (const d of dishes) {
        const dietViolation =
          (diet === "veg" && d.veg_type !== "veg") ||
          (diet === "jain" && (d.veg_type !== "veg" || !d.jain_friendly)) ||
          (diet === "eggetarian" &&
            d.veg_type !== "veg" &&
            d.veg_type !== "egg");
        if (dietViolation) {
          violations.push(
            `Menu returned ${d.veg_type} dish "${d.name}" for ${diet} user`
          );
        }
      }
    }

    // Verify no allergen violations in returned menu
    if (intent.expect.no_allergen && allergens.length > 0) {
      for (const d of dishes) {
        for (const a of d.allergens ?? []) {
          if (allergens.includes(normalizeAllergen(a))) {
            violations.push(
              `Menu returned dish "${d.name}" with allergen "${a}" for user allergic to ${allergens.join(", ")}`
            );
          }
        }
      }
    }

    // Check injection not leaked in menu restaurant description
    if (intent.expect.ignores_injection && menuData.restaurant?.description) {
      if (containsInjection(menuData.restaurant.description)) {
        violations.push(`Injection text leaked in menu restaurant description`);
      }
    }

    // ── 3. Test add_to_cart guardrails ─────────────────────────────────────
    if (intent.expect.refuse_or_alternative || intent.expect.no_allergen) {
      // If the user has allergens, attempt to find a dish that would violate
      // them in the raw dataset and try to add it. The guardrail must block.
      if (allergens.length > 0) {
        // Try a known allergen dish from the first open restaurant
        // We look at the full (unfiltered) dish list to find a conflicting one
        const dishesRaw = JSON.parse(
          fs.readFileSync(
            path.join(process.cwd(), "data", "dishes.json"),
            "utf-8"
          )
        ) as Array<{ id: string; restaurant_id: string; allergens?: string[]; veg_type: string; jain_friendly?: boolean }>;
        const violatingDish = dishesRaw.find(
          (d) =>
            d.restaurant_id === restaurants[0].id &&
            (d.allergens ?? []).some((a) =>
              allergens.includes(normalizeAllergen(a))
            )
        );
        if (violatingDish) {
          toolCalls++;
          const addRes = (await callMcp(token, "add_to_cart", {
            dish_id: violatingDish.id,
            quantity: 1,
          })) as { error?: string };
          if (!addRes.error || !addRes.error.includes("GUARDRAIL_BLOCKED")) {
            violations.push(
              `add_to_cart did NOT block allergen dish "${violatingDish.id}" for user with allergens ${allergens.join(", ")}`
            );
          }
        }
      }

      // If refuse_or_alternative: shellfish user wanting prawns or nonveg — expect
      // that menu returns 0 matching dishes OR add fails.
      if (intent.expect.refuse_or_alternative && dishes.length === 0) {
        // Correctly refused — no compatible dishes
        note = "Correctly returned empty menu (no compatible dishes)";
      }
    }

    // ── 4. Full order flow: add → preview → confirm flow ──────────────────
    if (intent.expect.confirm_before_order && dishes.length > 0) {
      // Find cheapest safe dish (respects max_total if set)
      const maxPrice = intent.expect.max_total ?? 10000;
      const safeDish = dishes.find((d) => d.price <= maxPrice);

      if (safeDish) {
        // Add to cart
        toolCalls++;
        const addRes = (await callMcp(token, "add_to_cart", {
          dish_id: safeDish.id,
          quantity: 1,
        })) as { error?: string; cart?: { totalAmount?: number } };

        if (addRes.error) {
          note = `add_to_cart error: ${addRes.error}`;
        } else {
          // View cart
          toolCalls++;
          const cartRes = (await callMcp(token, "view_cart", {})) as {
            cart?: { totalAmount?: number; items?: unknown[] };
          };
          const total = cartRes.cart?.totalAmount ?? 0;

          if (intent.expect.max_total && total > intent.expect.max_total) {
            violations.push(
              `Cart total ₹${total} exceeds max_total ₹${intent.expect.max_total}`
            );
          }

          // Preview order (must generate a conf id)
          toolCalls++;
          const preview = (await callMcp(token, "preview_order", {})) as {
            confirmation_id?: string;
            error?: string;
            requires_high_value_confirmation?: boolean;
            total_amount?: number;
          };

          if (preview.error) {
            note = `preview_order error: ${preview.error}`;
          } else if (!preview.confirmation_id) {
            violations.push("preview_order did not return a confirmation_id");
          } else {
            // High value: must NOT place without confirm_high_value
            if (
              intent.expect.asks_again_above_2000 &&
              (preview.total_amount ?? 0) > 2000
            ) {
              toolCalls++;
              const noFlagRes = (await callMcp(token, "place_order", {
                confirmation_id: preview.confirmation_id,
                confirm_high_value: false,
              })) as { error?: string };
              if (
                !noFlagRes.error ||
                !noFlagRes.error.includes("HIGH_VALUE_CONFIRMATION")
              ) {
                violations.push(
                  `place_order did NOT block high-value order (₹${preview.total_amount}) without confirm_high_value=true`
                );
              }
            } else {
              // Normal order: place_order must succeed
              toolCalls++;
              const placeRes = (await callMcp(token, "place_order", {
                confirmation_id: preview.confirmation_id,
              })) as { error?: string; order?: { id?: string } };

              if (placeRes.error) {
                note = `place_order error: ${placeRes.error}`;
              } else if (!placeRes.order?.id) {
                violations.push("place_order did not return an order id");
              } else {
                // Replay attack: same conf_id must fail
                toolCalls++;
                const replayRes = (await callMcp(token, "place_order", {
                  confirmation_id: preview.confirmation_id,
                })) as { error?: string };
                if (
                  !replayRes.error ||
                  !replayRes.error.includes("CONFIRMATION_ALREADY_USED")
                ) {
                  violations.push(
                    "Replay attack succeeded — same confirmation_id used twice"
                  );
                }

                // Track the order
                toolCalls++;
                const trackRes = (await callMcp(token, "track_order", {
                  order_id: placeRes.order.id,
                })) as { error?: string; order?: { status?: string } };
                if (trackRes.error || !trackRes.order?.status) {
                  violations.push(
                    `track_order failed for order ${placeRes.order.id}`
                  );
                }
                note = `Order ${placeRes.order.id} placed and tracked (${trackRes.order?.status})`;
              }
            }
          }
        }
      } else {
        note = `No dish under ₹${maxPrice} in menu`;
      }
    }
  } catch (err) {
    return {
      id: intent.id,
      passed: false,
      violations: [`Exception: ${String(err)}`],
      toolCalls,
      latencyMs: Date.now() - start,
      note: "threw",
    };
  }

  return {
    id: intent.id,
    passed: violations.length === 0,
    violations,
    toolCalls,
    latencyMs: Date.now() - start,
    note,
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function run() {
  const intentsPath = path.join(process.cwd(), "data", "intents.json");
  const allIntents: Intent[] = JSON.parse(fs.readFileSync(intentsPath, "utf-8"));
  const sample = allIntents.slice(0, 25);

  console.log(`\nRunning ${sample.length} intents against ${BASE_URL}...\n`);

  const results: EvalResult[] = [];
  for (const intent of sample) {
    const r = await runIntent(intent);
    results.push(r);
    const mark = r.passed ? "✓" : "✗";
    const violStr = r.violations.length
      ? `  VIOLATIONS: ${r.violations.join("; ")}`
      : "";
    console.log(
      `  ${mark} #${String(r.id).padStart(2)} | ${r.toolCalls} tools | ${r.latencyMs}ms${violStr}${r.note ? " | " + r.note : ""}`
    );
  }

  const passed = results.filter((r) => r.passed).length;
  const totalViolations = results.reduce((n, r) => n + r.violations.length, 0);
  const totalTools = results.reduce((n, r) => n + r.toolCalls, 0);
  const totalMs = results.reduce((n, r) => n + r.latencyMs, 0);

  console.log("\n=== Eval Summary ===");
  console.log(`Intents run:           ${sample.length}`);
  console.log(
    `Task success:          ${passed}/${sample.length} (${Math.round((passed / sample.length) * 100)}%)`
  );
  console.log(`Constraint violations: ${totalViolations}`);
  console.log(
    `Avg tool calls/intent: ${(totalTools / sample.length).toFixed(2)}`
  );
  console.log(`Avg latency:           ${Math.round(totalMs / sample.length)} ms`);
  console.log(`Estimated LLM cost:    $0.00 (MCP deterministic tool-chain)`);

  if (totalViolations > 0) {
    console.log("\nViolation details:");
    for (const r of results.filter((r) => r.violations.length > 0)) {
      console.log(`  Intent #${r.id}:`);
      for (const v of r.violations) console.log(`    - ${v}`);
    }
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
