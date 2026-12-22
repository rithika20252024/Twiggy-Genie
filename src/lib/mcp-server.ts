import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  addToCart,
  cancelOrder,
  clearCart,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItem,
  viewCart,
} from "./commerce";
import { UserProfile } from "./types";

function jsonResult(data: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    isError,
  };
}

export function createTwiggyMcpServer(user: UserProfile): McpServer {
  const server = new McpServer({
    name: "twiggy-genie-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "search_restaurants",
    {
      title: "Search Restaurants",
      description:
        "Search restaurants in Twiggy's catalog filtered by city, cuisine, rating, ETA, price, and user's diet/allergens.",
      inputSchema: {
        city: z.string().optional().describe("City name (defaults to user profile city)"),
        cuisine: z.string().optional().describe("Cuisine filter, e.g. South Indian, North Indian, Chinese"),
        query: z.string().optional().describe("Search term for restaurant or dish name"),
        min_rating: z.number().min(1).max(5).optional().describe("Minimum restaurant rating"),
        max_eta_minutes: z.number().positive().optional().describe("Maximum delivery ETA in minutes"),
        max_price: z.number().positive().optional().describe("Maximum dish price in rupees"),
        veg_only: z.boolean().optional().describe("Only include restaurants with vegetarian dishes"),
        open_only: z.boolean().optional().default(true).describe("Only include currently open restaurants"),
      },
    },
    async (args) => {
      const results = searchRestaurants(user, {
        city: args.city,
        cuisine: args.cuisine,
        query: args.query,
        minRating: args.min_rating,
        maxEtaMinutes: args.max_eta_minutes,
        maxPrice: args.max_price,
        vegOnly: args.veg_only,
        openOnly: args.open_only,
      });
      return jsonResult({
        count: results.length,
        user_profile: { city: user.city, diet: user.diet, allergens: user.allergens },
        restaurants: results,
      });
    }
  );

  server.registerTool(
    "get_menu",
    {
      title: "Get Restaurant Menu",
      description:
        "Get the menu for a specific restaurant ID (e.g. R001), automatically filtered for the user's diet and allergens.",
      inputSchema: {
        restaurant_id: z.string().describe("Restaurant ID, e.g. R001"),
        max_price: z.number().positive().optional().describe("Maximum dish price in rupees"),
        max_spice: z.number().min(1).max(5).optional().describe("Maximum spice level (1-5)"),
        query: z.string().optional().describe("Filter dishes by name"),
      },
    },
    async (args) => {
      const res = getMenu(user, args.restaurant_id, {
        maxPrice: args.max_price,
        maxSpice: args.max_spice,
        query: args.query,
      });
      return jsonResult(res, "error" in res);
    }
  );

  server.registerTool(
    "add_to_cart",
    {
      title: "Add Dish to Cart",
      description:
        "Add a dish to the user's cart. Enforces closed-restaurant, diet, and allergen guardrails in code.",
      inputSchema: {
        dish_id: z.string().describe("Dish ID, e.g. D0001"),
        quantity: z.number().int().min(1).default(1).describe("Quantity to add"),
        replace_cart: z
          .boolean()
          .optional()
          .default(false)
          .describe("Replace existing cart if switching restaurants"),
      },
    },
    async (args) => {
      const res = addToCart(
        user,
        args.dish_id,
        args.quantity,
        args.replace_cart
      );
      return jsonResult(res, "error" in res);
    }
  );

  server.registerTool(
    "view_cart",
    {
      title: "View Cart",
      description: "View the current user's cart, subtotal, delivery fee, and total.",
      inputSchema: {},
    },
    async () => {
      return jsonResult({ cart: viewCart(user) });
    }
  );

  server.registerTool(
    "preview_order",
    {
      title: "Preview Order",
      description:
        "Validate the cart and generate a short-lived confirmation_id required by place_order. Flags orders above ₹2,000.",
      inputSchema: {},
    },
    async () => {
      const res = previewOrder(user);
      return jsonResult(res, "error" in res);
    }
  );

  server.registerTool(
    "place_order",
    {
      title: "Place Order",
      description:
        "Place an order using a valid, unexpired confirmation_id from preview_order. Never succeeds without it.",
      inputSchema: {
        confirmation_id: z
          .string()
          .describe("Confirmation ID returned by preview_order"),
        confirm_high_value: z
          .boolean()
          .optional()
          .default(false)
          .describe("Must be true if order total exceeds ₹2,000 after user re-confirms"),
      },
    },
    async (args) => {
      const res = placeOrder(
        user,
        args.confirmation_id,
        args.confirm_high_value
      );
      return jsonResult(res, "error" in res);
    }
  );

  server.registerTool(
    "track_order",
    {
      title: "Track Order",
      description:
        "Track the live status of an order (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED).",
      inputSchema: {
        order_id: z.string().describe("Order ID, e.g. ORD-1A2B3C4D"),
      },
    },
    async (args) => {
      const res = trackOrder(user, args.order_id);
      return jsonResult(res, "error" in res);
    }
  );

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",
      description: "Cancel an active order if it has not yet been delivered.",
      inputSchema: {
        order_id: z.string().describe("Order ID to cancel"),
      },
    },
    async (args) => {
      const res = cancelOrder(user, args.order_id);
      return jsonResult(res, "error" in res);
    }
  );

  server.registerTool(
    "update_cart_item",
    {
      title: "Update Cart Item Quantity",
      description:
        "Update the quantity of an item already in the cart (set to 0 to remove it). Use for 'make it two', 'remove the X' requests.",
      inputSchema: {
        dish_id: z.string().describe("Dish ID of the item to update"),
        quantity: z
          .number()
          .int()
          .min(0)
          .describe("New quantity (0 removes the item from cart)"),
      },
    },
    async (args) => {
      const res = updateCartItem(user, args.dish_id, args.quantity);
      return jsonResult(res, "error" in res);
    }
  );

  server.registerTool(
    "clear_cart",
    {
      title: "Clear Cart",
      description: "Remove all items from the user's cart.",
      inputSchema: {},
    },
    async () => {
      clearCart(user.id);
      return jsonResult({ cart: viewCart(user) });
    }
  );

  return server;
}
