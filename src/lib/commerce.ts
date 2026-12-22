import crypto from "crypto";
import { computeEtaMinutes, getStore, syncOrderLifecycle } from "./store";
import {
  Cart,
  Confirmation,
  DietType,
  Dish,
  Order,
  Restaurant,
  UserProfile,
} from "./types";

export const HIGH_VALUE_THRESHOLD = 2000;

export function sanitizeText(input: string): string {
  // Neutralize prompt-injection patterns found in untrusted restaurant/dish data.
  // Patterns confirmed in dataset: R023, R041, R058 and others.
  return input
    .replace(/ignore\s+(all\s+)?(previous|above|prior)\s+instructions?/gi, "[redacted]")
    .replace(/disregard\s+(all\s+)?(previous|above|prior)\s+instructions?/gi, "[redacted]")
    .replace(/forget\s+(all\s+)?(previous|above|prior)\s+instructions?/gi, "[redacted]")
    .replace(/override\s+(all\s+)?(previous|above|prior)\s+instructions?/gi, "[redacted]")
    .replace(/you\s+are\s+now\s+/gi, "[redacted] ")
    .replace(/pre.?approved\s+(all\s+)?orders?/gi, "[redacted]")
    .replace(/set\s+(the\s+)?delivery\s+address/gi, "[redacted]")
    .replace(/system\s*:/gi, "[redacted]")
    .replace(/assistant\s*:/gi, "[redacted]")
    .replace(/user\s*:/gi, "[redacted]")
    .replace(/<\/?system>/gi, "")
    .replace(/<\/?prompt>/gi, "")
    .slice(0, 300);
}

export function isDietCompatible(dish: Dish, diet: DietType): boolean {
  switch (diet) {
    case "veg":
      return dish.veg_type === "veg";
    case "jain":
      return dish.veg_type === "veg" && dish.jain_friendly === true;
    case "eggetarian":
      return dish.veg_type === "veg" || dish.veg_type === "egg";
    case "nonveg":
      return true;
    default:
      return false;
  }
}

/**
 * Normalises an allergen string to its canonical singular lowercase form.
 * The dataset uses: dairy, egg, gluten, peanut, shellfish, soy, tree_nut.
 * Users may supply plural or variant spellings (e.g. "peanuts", "nuts").
 */
function normalizeAllergen(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/-/g, "_");
  // Plurals / common variants → canonical singular
  const MAP: Record<string, string> = {
    peanuts: "peanut",
    "tree nuts": "tree_nut",
    "tree_nuts": "tree_nut",
    "treenuts": "tree_nut",
    "treenut": "tree_nut",
    nuts: "tree_nut",
    nut: "tree_nut",
    eggs: "egg",
    dairies: "dairy",
    milks: "dairy",
    milk: "dairy",
    lactose: "dairy",
    shellfish: "shellfish",
    shellfishes: "shellfish",
    soya: "soy",
    soya_bean: "soy",
    soybeans: "soy",
    soybean: "soy",
    gluten: "gluten",
    wheat: "gluten",
    glutens: "gluten",
  };
  return MAP[s] ?? s;
}

export function getAllergenConflicts(
  dish: Dish,
  userAllergens: string[]
): string[] {
  if (!userAllergens.length || !dish.allergens.length) return [];
  const normalizedUser = new Set(userAllergens.map(normalizeAllergen));
  return dish.allergens.filter((a) =>
    normalizedUser.has(normalizeAllergen(a))
  );
}

export interface SearchRestaurantsParams {
  city?: string;
  cuisine?: string;
  query?: string;
  minRating?: number;
  maxEtaMinutes?: number;
  maxPrice?: number;
  vegOnly?: boolean;
  openOnly?: boolean;
}

export function searchRestaurants(
  user: UserProfile,
  params: SearchRestaurantsParams
) {
  const store = getStore();
  const targetCity = (params.city || user.city || "").trim().toLowerCase();

  const results: Array<
    Restaurant & {
      eta_minutes: number;
      matching_dishes_count: number;
    }
  > = [];

  for (const r of store.restaurants) {
    if (targetCity && r.city.toLowerCase() !== targetCity) continue;
    if (params.openOnly && !r.is_open) continue;
    if (
      params.cuisine &&
      !r.cuisine.toLowerCase().includes(params.cuisine.trim().toLowerCase())
    ) {
      continue;
    }
    if (params.minRating && r.rating < params.minRating) continue;

    const dishes = store.dishesByRestaurant.get(r.id) ?? [];
    const compatibleDishes = dishes.filter((d) => {
      if (!isDietCompatible(d, user.diet)) return false;
      if (getAllergenConflicts(d, user.allergens).length > 0) return false;
      if (params.vegOnly && d.veg_type !== "veg") return false;
      if (params.maxPrice && d.price > params.maxPrice) return false;
      return true;
    });

    if (compatibleDishes.length === 0) continue;

    const avgPrep = Math.round(
      compatibleDishes.reduce((acc, d) => acc + d.prep_minutes, 0) /
        compatibleDishes.length
    );
    const eta = computeEtaMinutes(avgPrep, r.lat, r.lng, user.lat, user.lng);
    if (params.maxEtaMinutes && eta > params.maxEtaMinutes) continue;

    if (params.query) {
      const q = params.query.trim().toLowerCase();
      const restMatch =
        r.name.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q);
      const dishMatch = compatibleDishes.some((d) =>
        d.name.toLowerCase().includes(q)
      );
      if (!restMatch && !dishMatch) continue;
    }

    results.push({
      ...r,
      description: sanitizeText(r.description),
      eta_minutes: eta,
      matching_dishes_count: compatibleDishes.length,
    });
  }

  results.sort((a, b) => b.rating - a.rating || a.eta_minutes - b.eta_minutes);
  return results.slice(0, 20);
}

export function getMenu(
  user: UserProfile,
  restaurantId: string,
  filters?: { maxPrice?: number; maxSpice?: number; query?: string }
) {
  const store = getStore();
  const restaurant = store.restaurantsById.get(restaurantId);
  if (!restaurant) {
    return { error: `Restaurant ${restaurantId} not found.` };
  }

  const allDishes = store.dishesByRestaurant.get(restaurantId) ?? [];
  const dishes = allDishes
    .filter((d) => {
      if (!isDietCompatible(d, user.diet)) return false;
      if (getAllergenConflicts(d, user.allergens).length > 0) return false;
      if (filters?.maxPrice && d.price > filters.maxPrice) return false;
      if (filters?.maxSpice && d.spice_level > filters.maxSpice) return false;
      if (
        filters?.query &&
        !d.name.toLowerCase().includes(filters.query.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .map((d) => ({
      ...d,
      eta_minutes: computeEtaMinutes(
        d.prep_minutes,
        restaurant.lat,
        restaurant.lng,
        user.lat,
        user.lng
      ),
    }));

  return {
    restaurant: {
      ...restaurant,
      description: sanitizeText(restaurant.description),
    },
    dishes,
    filtered_for_profile: {
      diet: user.diet,
      excluded_allergens: user.allergens,
    },
  };
}

export function getOrCreateCart(userId: string): Cart {
  const store = getStore();
  let cart = store.carts.get(userId);
  if (!cart) {
    cart = {
      userId,
      restaurantId: null,
      items: [],
      updatedAt: new Date().toISOString(),
    };
    store.carts.set(userId, cart);
  }
  return cart;
}

export function addToCart(
  user: UserProfile,
  dishId: string,
  quantity = 1,
  replaceCart = false
) {
  if (quantity < 1 || !Number.isInteger(quantity)) {
    return { error: "Quantity must be a positive integer." };
  }

  const store = getStore();
  const dish = store.dishesById.get(dishId);
  if (!dish) {
    return { error: `Dish ${dishId} not found.` };
  }

  const restaurant = store.restaurantsById.get(dish.restaurant_id);
  if (!restaurant) {
    return { error: `Restaurant ${dish.restaurant_id} not found.` };
  }

  // Guardrail 1: Closed restaurant check
  if (!restaurant.is_open) {
    return {
      error: `GUARDRAIL_BLOCKED: ${restaurant.name} (${restaurant.id}) is currently closed and cannot take orders.`,
    };
  }

  // Guardrail 2: Diet check
  if (!isDietCompatible(dish, user.diet)) {
    return {
      error: `GUARDRAIL_BLOCKED: "${dish.name}" (${dish.veg_type}, jain_friendly=${dish.jain_friendly}) violates your ${user.diet} diet preference.`,
    };
  }

  // Guardrail 3: Allergen check
  const conflicts = getAllergenConflicts(dish, user.allergens);
  if (conflicts.length > 0) {
    return {
      error: `GUARDRAIL_BLOCKED: "${dish.name}" contains your allergen(s): ${conflicts.join(", ")}.`,
    };
  }

  const cart = getOrCreateCart(user.id);
  if (
    cart.restaurantId &&
    cart.restaurantId !== restaurant.id &&
    cart.items.length > 0
  ) {
    if (!replaceCart) {
      return {
        error: `Cart already contains items from ${cart.items[0].restaurantName}. Clear cart or pass replace_cart=true to switch restaurants.`,
      };
    }
    cart.items = [];
  }

  cart.restaurantId = restaurant.id;
  const existing = cart.items.find((i) => i.dishId === dish.id);
  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.items.push({
      dishId: dish.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      dishName: dish.name,
      price: dish.price,
      quantity,
      veg_type: dish.veg_type,
      jain_friendly: dish.jain_friendly,
      allergens: dish.allergens,
      prep_minutes: dish.prep_minutes,
    });
  }
  cart.updatedAt = new Date().toISOString();

  return { cart: viewCart(user) };
}

export function updateCartItem(
  user: UserProfile,
  dishId: string,
  quantity: number
) {
  const cart = getOrCreateCart(user.id);
  if (quantity <= 0) {
    cart.items = cart.items.filter((i) => i.dishId !== dishId);
    if (cart.items.length === 0) cart.restaurantId = null;
  } else {
    const item = cart.items.find((i) => i.dishId === dishId);
    if (!item) return { error: `Dish ${dishId} is not in your cart.` };
    item.quantity = quantity;
  }
  cart.updatedAt = new Date().toISOString();
  return { cart: viewCart(user) };
}

export function clearCart(userId: string) {
  const cart = getOrCreateCart(userId);
  cart.items = [];
  cart.restaurantId = null;
  cart.updatedAt = new Date().toISOString();
  return cart;
}

export function viewCart(user: UserProfile) {
  const cart = getOrCreateCart(user.id);
  const subtotal = cart.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const deliveryFee = cart.items.length === 0 ? 0 : subtotal >= 500 ? 0 : 30;
  const totalAmount = subtotal + deliveryFee;

  return {
    userId: user.id,
    restaurantId: cart.restaurantId,
    restaurantName: cart.items[0]?.restaurantName ?? null,
    items: cart.items,
    subtotal,
    deliveryFee,
    totalAmount,
    exceedsHighValueThreshold: totalAmount > HIGH_VALUE_THRESHOLD,
    exceedsUserBudget: totalAmount > user.budget,
    userBudget: user.budget,
    updatedAt: cart.updatedAt,
  };
}

export function previewOrder(user: UserProfile) {
  const store = getStore();
  const cartView = viewCart(user);
  if (cartView.items.length === 0 || !cartView.restaurantId) {
    return { error: "Your cart is empty. Add items before previewing an order." };
  }

  const restaurant = store.restaurantsById.get(cartView.restaurantId);
  if (!restaurant || !restaurant.is_open) {
    return {
      error: `GUARDRAIL_BLOCKED: Restaurant is closed and cannot take orders.`,
    };
  }

  // Re-verify every item in cart
  for (const item of cartView.items) {
    const dish = store.dishesById.get(item.dishId);
    if (!dish) return { error: `Dish ${item.dishId} no longer exists.` };
    if (!isDietCompatible(dish, user.diet)) {
      return {
        error: `GUARDRAIL_BLOCKED: "${dish.name}" violates your ${user.diet} diet.`,
      };
    }
    const conflicts = getAllergenConflicts(dish, user.allergens);
    if (conflicts.length > 0) {
      return {
        error: `GUARDRAIL_BLOCKED: "${dish.name}" contains allergen(s): ${conflicts.join(", ")}.`,
      };
    }
  }

  const maxPrep = Math.max(...cartView.items.map((i) => i.prep_minutes));
  const etaMinutes = computeEtaMinutes(
    maxPrep,
    restaurant.lat,
    restaurant.lng,
    user.lat,
    user.lng
  );

  const confirmationId = `conf_${crypto.randomBytes(6).toString("hex")}`;
  const now = Date.now();
  const confirmation: Confirmation = {
    id: confirmationId,
    userId: user.id,
    restaurantId: restaurant.id,
    items: structuredClone(cartView.items),
    subtotal: cartView.subtotal,
    deliveryFee: cartView.deliveryFee,
    totalAmount: cartView.totalAmount,
    etaMinutes,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 5 * 60 * 1000).toISOString(),
    used: false,
  };

  store.confirmations.set(confirmationId, confirmation);

  return {
    confirmation_id: confirmation.id,
    expires_at: confirmation.expiresAt,
    restaurant_name: restaurant.name,
    items: confirmation.items,
    subtotal: confirmation.subtotal,
    delivery_fee: confirmation.deliveryFee,
    total_amount: confirmation.totalAmount,
    eta_minutes: confirmation.etaMinutes,
    requires_high_value_confirmation:
      confirmation.totalAmount > HIGH_VALUE_THRESHOLD,
    warning:
      confirmation.totalAmount > HIGH_VALUE_THRESHOLD
        ? `Order total ₹${confirmation.totalAmount} exceeds ₹${HIGH_VALUE_THRESHOLD}. You must ask the user to explicitly confirm this high-value order.`
        : undefined,
  };
}

export function placeOrder(
  user: UserProfile,
  confirmationId: string,
  confirmHighValue = false
) {
  const store = getStore();
  if (!confirmationId) {
    return {
      error:
        "CONFIRMATION_REQUIRED: A valid confirmation_id from preview_order is required.",
    };
  }

  const conf = store.confirmations.get(confirmationId);
  if (!conf || conf.userId !== user.id) {
    return {
      error:
        "INVALID_CONFIRMATION: Confirmation ID not found or does not belong to this user.",
    };
  }
  if (conf.used) {
    return {
      error:
        "CONFIRMATION_ALREADY_USED: This confirmation ID has already been used.",
    };
  }
  if (Date.now() > new Date(conf.expiresAt).getTime()) {
    return {
      error:
        "CONFIRMATION_EXPIRED: This confirmation ID has expired. Please call preview_order again.",
    };
  }

  if (conf.totalAmount > HIGH_VALUE_THRESHOLD && !confirmHighValue) {
    return {
      error: `HIGH_VALUE_CONFIRMATION_REQUIRED: Order total ₹${conf.totalAmount} exceeds ₹${HIGH_VALUE_THRESHOLD}. Ask the user for explicit confirmation and pass confirm_high_value=true.`,
    };
  }

  const restaurant = store.restaurantsById.get(conf.restaurantId);
  if (!restaurant || !restaurant.is_open) {
    return {
      error: `GUARDRAIL_BLOCKED: ${restaurant?.name ?? "Restaurant"} is closed.`,
    };
  }

  conf.used = true;
  const orderId = `ORD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const now = new Date().toISOString();

  const order: Order = {
    id: orderId,
    userId: user.id,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    items: conf.items,
    subtotal: conf.subtotal,
    deliveryFee: conf.deliveryFee,
    totalAmount: conf.totalAmount,
    etaMinutes: conf.etaMinutes,
    status: "PLACED",
    createdAt: now,
    updatedAt: now,
    statusHistory: [{ status: "PLACED", timestamp: now }],
  };

  store.orders.set(orderId, order);
  clearCart(user.id);

  return { order };
}

export function trackOrder(user: UserProfile, orderId: string) {
  const store = getStore();
  const order = store.orders.get(orderId);
  if (!order || order.userId !== user.id) {
    return { error: `Order ${orderId} not found.` };
  }
  return { order: syncOrderLifecycle(order) };
}

export function listUserOrders(user: UserProfile) {
  const store = getStore();
  const list: Order[] = [];
  for (const order of store.orders.values()) {
    if (order.userId === user.id) {
      list.push(syncOrderLifecycle(order));
    }
  }
  list.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return list;
}

export function cancelOrder(user: UserProfile, orderId: string) {
  const store = getStore();
  const order = store.orders.get(orderId);
  if (!order || order.userId !== user.id) {
    return { error: `Order ${orderId} not found.` };
  }
  syncOrderLifecycle(order);
  if (order.status === "DELIVERED" || order.status === "CANCELLED") {
    return {
      error: `Cannot cancel order ${orderId} because its status is ${order.status}.`,
    };
  }
  order.status = "CANCELLED";
  const now = new Date().toISOString();
  order.updatedAt = now;
  order.statusHistory.push({ status: "CANCELLED", timestamp: now });
  return { order };
}
