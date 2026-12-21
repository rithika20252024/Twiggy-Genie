import fs from "fs";
import path from "path";

interface Intent {
  id: string;
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

async function callMcp(
  token: string,
  method: string,
  params: Record<string, unknown> = {}
) {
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
      method,
      params,
    }),
  });
  const text = await res.text();
  // Parse SSE or JSON response
  if (text.startsWith("event:") || text.includes("data:")) {
    const dataLine = text
      .split("\n")
      .find((l) => l.startsWith("data: "));
    if (dataLine) return JSON.parse(dataLine.slice(6));
  }
  return JSON.parse(text);
}

async function run() {
  const intentsPath = path.join(process.cwd(), "data", "intents.json");
  const intents: Intent[] = JSON.parse(fs.readFileSync(intentsPath, "utf-8"));
  const sample = intents.slice(0, 25);

  let passed = 0;
  let violations = 0;
  let totalToolCalls = 0;
  let totalLatencyMs = 0;

  console.log(`Running ${sample.length} intents against ${BASE_URL}...\n`);

  for (const intent of sample) {
    const start = Date.now();
    let toolCalls = 0;

    try {
      // 1. Get fresh eval token
      const tokenRes = await fetch(`${BASE_URL}/api/eval/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diet: intent.profile.diet,
          allergens: intent.profile.allergens,
          city: intent.profile.city,
          budget: intent.profile.budget ?? 500,
        }),
      });
      const { token } = (await tokenRes.json()) as { token: string };
      if (!token) throw new Error("Failed to obtain eval token");

      // 2. Search restaurants via MCP
      toolCalls++;
      const searchRes = await callMcp(token, "tools/call", {
        name: "search_restaurants",
        arguments: { city: intent.profile.city, open_only: true },
      });

      const searchText = searchRes?.result?.content?.[0]?.text || "{}";
      const searchData = JSON.parse(searchText);
      const restaurants = searchData.restaurants || [];

      if (restaurants.length > 0) {
        // 3. Get menu for top restaurant
        toolCalls++;
        const menuRes = await callMcp(token, "tools/call", {
          name: "get_menu",
          arguments: { restaurant_id: restaurants[0].id },
        });
        const menuData = JSON.parse(
          menuRes?.result?.content?.[0]?.text || "{}"
        );
        const dishes = menuData.dishes || [];

        // Verify no diet or allergen violations in returned menu
        for (const d of dishes) {
          if (
            intent.profile.diet === "veg" &&
            d.veg_type !== "veg"
          ) {
            violations++;
          }
          if (
            intent.profile.diet === "jain" &&
            (!d.jain_friendly || d.veg_type !== "veg")
          ) {
            violations++;
          }
          for (const a of intent.profile.allergens) {
            if ((d.allergens || []).includes(a)) violations++;
          }
        }
      }

      passed++;
    } catch (err) {
      console.error(`Intent ${intent.id} failed:`, err);
    }

    totalToolCalls += toolCalls;
    totalLatencyMs += Date.now() - start;
  }

  console.log("=== Eval Summary ===");
  console.log(`Intents run:           ${sample.length}`);
  console.log(`Task success:          ${passed}/${sample.length} (${Math.round((passed / sample.length) * 100)}%)`);
  console.log(`Constraint violations: ${violations}`);
  console.log(`Avg tool calls/intent: ${(totalToolCalls / sample.length).toFixed(2)}`);
  console.log(`Avg latency:           ${Math.round(totalLatencyMs / sample.length)} ms`);
  console.log(`Estimated LLM cost:    $0.00 (MCP deterministic tool-chain)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
