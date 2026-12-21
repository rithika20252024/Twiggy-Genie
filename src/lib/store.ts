import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import {
  Cart,
  Confirmation,
  Dish,
  Order,
  OrderStatus,
  Restaurant,
  UserProfile,
} from "./types";

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  pune: { lat: 18.5204, lng: 73.8567 },
};

export function getCityCoords(city: string): { lat: number; lng: number } {
  const key = city.trim().toLowerCase();
  return CITY_COORDS[key] ?? CITY_COORDS.bengaluru;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function computeEtaMinutes(
  prepMinutes: number,
  restLat: number,
  restLng: number,
  userLat: number,
  userLng: number
): number {
  const distKm = haversineKm(restLat, restLng, userLat, userLng);
  // Assume ~2.5 min per km + 4 min pickup/handoff buffer
  const travelMinutes = Math.round(distKm * 2.5 + 4);
  return Math.max(prepMinutes + travelMinutes, prepMinutes + 5);
}

interface StoreState {
  restaurants: Restaurant[];
  restaurantsById: Map<string, Restaurant>;
  dishes: Dish[];
  dishesById: Map<string, Dish>;
  dishesByRestaurant: Map<string, Dish[]>;
  users: Map<string, UserProfile>;
  usersByEmail: Map<string, UserProfile>;
  carts: Map<string, Cart>;
  orders: Map<string, Order>;
  confirmations: Map<string, Confirmation>;
}

const globalForStore = globalThis as unknown as {
  __twiggyStore?: StoreState;
};

function loadDataset(): { restaurants: Restaurant[]; dishes: Dish[] } {
  const dataDir = path.join(process.cwd(), "data");
  const restRaw = fs.readFileSync(
    path.join(dataDir, "restaurants.json"),
    "utf-8"
  );
  const dishRaw = fs.readFileSync(path.join(dataDir, "dishes.json"), "utf-8");
  return {
    restaurants: JSON.parse(restRaw) as Restaurant[],
    dishes: JSON.parse(dishRaw) as Dish[],
  };
}

function initStore(): StoreState {
  const { restaurants, dishes } = loadDataset();
  const restaurantsById = new Map<string, Restaurant>();
  for (const r of restaurants) {
    restaurantsById.set(r.id, r);
  }

  const dishesById = new Map<string, Dish>();
  const dishesByRestaurant = new Map<string, Dish[]>();
  for (const d of dishes) {
    dishesById.set(d.id, d);
    const list = dishesByRestaurant.get(d.restaurant_id) ?? [];
    list.push(d);
    dishesByRestaurant.set(d.restaurant_id, list);
  }

  const users = new Map<string, UserProfile>();
  const usersByEmail = new Map<string, UserProfile>();

  // Seed demo user
  const demoCoords = getCityCoords("Bengaluru");
  const demoUser: UserProfile = {
    id: "user_demo_1",
    email: "demo@twiggy.in",
    name: "Aarav (Demo)",
    passwordHash: bcrypt.hashSync("demo1234", 8),
    city: "Bengaluru",
    address: "Indiranagar 100ft Rd, Bengaluru",
    lat: demoCoords.lat,
    lng: demoCoords.lng,
    diet: "veg",
    allergens: ["peanuts"],
    budget: 500,
    createdAt: new Date().toISOString(),
  };
  users.set(demoUser.id, demoUser);
  usersByEmail.set(demoUser.email, demoUser);

  const jainCoords = getCityCoords("Mumbai");
  const jainUser: UserProfile = {
    id: "user_demo_2",
    email: "jain@twiggy.in",
    name: "Meera (Jain)",
    passwordHash: bcrypt.hashSync("demo1234", 8),
    city: "Mumbai",
    address: "Bandra West, Mumbai",
    lat: jainCoords.lat,
    lng: jainCoords.lng,
    diet: "jain",
    allergens: ["dairy"],
    budget: 600,
    createdAt: new Date().toISOString(),
  };
  users.set(jainUser.id, jainUser);
  usersByEmail.set(jainUser.email, jainUser);

  return {
    restaurants,
    restaurantsById,
    dishes,
    dishesById,
    dishesByRestaurant,
    users,
    usersByEmail,
    carts: new Map(),
    orders: new Map(),
    confirmations: new Map(),
  };
}

export function getStore(): StoreState {
  if (!globalForStore.__twiggyStore) {
    globalForStore.__twiggyStore = initStore();
  }
  return globalForStore.__twiggyStore;
}

/**
 * Order-status simulator: advances order status based on elapsed time since creation.
 * PLACED (0s) -> ACCEPTED (8s) -> PREPARING (20s) -> OUT_FOR_DELIVERY (35s) -> DELIVERED (55s)
 */
export function syncOrderLifecycle(order: Order): Order {
  if (order.status === "CANCELLED" || order.status === "DELIVERED") {
    return order;
  }

  const elapsedSec = (Date.now() - new Date(order.createdAt).getTime()) / 1000;
  const stages: { status: OrderStatus; atSec: number }[] = [
    { status: "PLACED", atSec: 0 },
    { status: "ACCEPTED", atSec: 8 },
    { status: "PREPARING", atSec: 20 },
    { status: "OUT_FOR_DELIVERY", atSec: 35 },
    { status: "DELIVERED", atSec: 55 },
  ];

  let latestStatus: OrderStatus = order.status;
  for (const stage of stages) {
    if (elapsedSec >= stage.atSec) {
      latestStatus = stage.status;
      if (!order.statusHistory.some((h) => h.status === stage.status)) {
        const ts = new Date(
          new Date(order.createdAt).getTime() + stage.atSec * 1000
        ).toISOString();
        order.statusHistory.push({ status: stage.status, timestamp: ts });
      }
    }
  }

  if (latestStatus !== order.status) {
    order.status = latestStatus;
    order.updatedAt = new Date().toISOString();
  }
  return order;
}
