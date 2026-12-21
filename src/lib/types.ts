export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: DietType;
  allergens: string[];
  budget: number;
  createdAt: string;
}

export type PublicUser = Omit<UserProfile, "passwordHash">;

export interface CartItem {
  dishId: string;
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  price: number;
  quantity: number;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  allergens: string[];
  prep_minutes: number;
}

export interface Cart {
  userId: string;
  restaurantId: string | null;
  items: CartItem[];
  updatedAt: string;
}

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface Order {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  statusHistory: { status: OrderStatus; timestamp: string }[];
}

export interface Confirmation {
  id: string;
  userId: string;
  restaurantId: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number;
  createdAt: string;
  expiresAt: string;
  used: boolean;
}
