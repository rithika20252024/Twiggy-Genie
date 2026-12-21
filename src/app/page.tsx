"use client";

import { useChat } from "ai/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  LogOut,
  MapPin,
  Package,
  Send,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  Wrench,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  budget: number;
}

interface CartItem {
  dishId: string;
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  price: number;
  quantity: number;
}

interface CartView {
  restaurantName: string | null;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  exceedsHighValueThreshold: boolean;
  exceedsUserBudget: boolean;
}

interface Order {
  id: string;
  restaurantName: string;
  items: CartItem[];
  totalAmount: number;
  etaMinutes: number;
  status: string;
  createdAt: string;
}

const ORDER_STAGES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export default function Home() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authError, setAuthError] = useState("");

  // Auth form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<UserProfile["diet"]>("veg");
  const [allergensInput, setAllergensInput] = useState("peanuts");
  const [budget, setBudget] = useState(500);

  // Profile modal
  const [showProfileModal, setShowProfileModal] = useState(false);

  // Cart & Orders
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/profile");
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const fetchCart = useCallback(async () => {
    const res = await fetch("/api/cart");
    if (res.ok) {
      const data = await res.json();
      setCart(data.cart);
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    const res = await fetch("/api/orders");
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (user) {
      fetchCart();
      fetchOrders();
    }
  }, [user, fetchCart, fetchOrders]);

  // Poll active orders every 4s for live order tracking (G3)
  useEffect(() => {
    if (!user) return;
    const hasActive = orders.some(
      (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
    );
    if (!hasActive) return;
    const interval = setInterval(fetchOrders, 4000);
    return () => clearInterval(interval);
  }, [user, orders, fetchOrders]);

  const { messages, input, handleInputChange, handleSubmit, isLoading, append } =
    useChat({
      api: "/api/chat",
      onFinish: () => {
        fetchCart();
        fetchOrders();
      },
    });

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    const endpoint =
      authMode === "login" ? "/api/auth/login" : "/api/auth/signup";
    const payload =
      authMode === "login"
        ? { email, password }
        : {
            email,
            password,
            name,
            city,
            diet,
            allergens: allergensInput
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            budget: Number(budget),
          };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || "Authentication failed");
      return;
    }
    setUser(data.user);
  }

  async function handleDemoLogin(demoEmail: string) {
    setAuthError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: demoEmail, password: "demo1234" }),
    });
    const data = await res.json();
    if (res.ok) {
      setUser(data.user);
    } else {
      setAuthError(data.error || "Demo login failed");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setCart(null);
    setOrders([]);
  }

  async function handleUpdateCartQty(dishId: string, quantity: number) {
    await fetch("/api/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dishId, quantity }),
    });
    fetchCart();
  }

  async function handleClearCart() {
    await fetch("/api/cart", { method: "DELETE" });
    fetchCart();
  }

  async function handleCancelOrder(orderId: string) {
    await fetch(`/api/orders/${orderId}`, { method: "DELETE" });
    fetchOrders();
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        city: user.city,
        address: user.address,
        diet: user.diet,
        allergens: user.allergens,
        budget: Number(user.budget),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      setShowProfileModal(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-stone-500">
        Loading Twiggy Genie...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-white to-amber-50 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-stone-200 p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900">
                Twiggy Genie
              </h1>
              <p className="text-xs text-stone-500">
                AI Food Ordering over MCP
              </p>
            </div>
          </div>

          <div className="flex gap-2 mb-6 bg-stone-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition ${
                authMode === "login"
                  ? "bg-white shadow text-stone-900"
                  : "text-stone-500"
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("signup")}
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition ${
                authMode === "signup"
                  ? "bg-white shadow text-stone-900"
                  : "text-stone-500"
              }`}
            >
              Sign up
            </button>
          </div>

          {authError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === "signup" && (
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rithika"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
              />
            </div>

            {authMode === "signup" && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    City
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                  >
                    <option>Bengaluru</option>
                    <option>Mumbai</option>
                    <option>Delhi</option>
                    <option>Hyderabad</option>
                    <option>Chennai</option>
                    <option>Pune</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Diet
                  </label>
                  <select
                    value={diet}
                    onChange={(e) =>
                      setDiet(e.target.value as UserProfile["diet"])
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                  >
                    <option value="veg">Veg</option>
                    <option value="jain">Jain</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Allergens (comma-sep)
                  </label>
                  <input
                    type="text"
                    value={allergensInput}
                    onChange={(e) => setAllergensInput(e.target.value)}
                    placeholder="peanuts, dairy"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Default Budget (₹)
                  </label>
                  <input
                    type="number"
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg text-sm transition cursor-pointer"
            >
              {authMode === "login" ? "Log in" : "Create account"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-stone-200">
            <p className="text-xs text-stone-500 mb-2 text-center">
              Quick Demo Logins
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleDemoLogin("demo@twiggy.in")}
                className="py-2 px-3 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-medium text-stone-700 transition cursor-pointer"
              >
                Veg · Bengaluru
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin("jain@twiggy.in")}
                className="py-2 px-3 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-medium text-stone-700 transition cursor-pointer"
              >
                Jain · Mumbai
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-stone-50">
      {/* Header */}
      <header className="bg-white border-b border-stone-200 px-6 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-stone-900 leading-tight">
              Twiggy Genie
            </h1>
            <p className="text-xs text-stone-500">
              MCP Endpoint: <code className="bg-stone-100 px-1 rounded">/mcp</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 text-xs bg-stone-100 px-3 py-1.5 rounded-full text-stone-700">
            <MapPin className="w-3.5 h-3.5 text-orange-500" />
            <span>{user.city}</span>
            <span className="text-stone-300">|</span>
            <span className="uppercase font-semibold text-emerald-700">
              {user.diet}
            </span>
            {user.allergens.length > 0 && (
              <>
                <span className="text-stone-300">|</span>
                <span className="text-red-600">
                  No {user.allergens.join(", ")}
                </span>
              </>
            )}
            <span className="text-stone-300">|</span>
            <span>₹{user.budget}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowProfileModal(true)}
            className="p-2 text-stone-600 hover:bg-stone-100 rounded-lg transition cursor-pointer"
            title="Edit Profile"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 text-stone-600 hover:bg-stone-100 rounded-lg transition cursor-pointer"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chat Column */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col h-[calc(100vh-8rem)]">
          <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-orange-500" />
              <span className="font-semibold text-sm text-stone-800">
                Genie Ordering Assistant
              </span>
            </div>
            <span className="text-xs text-stone-400">
              Streaming · Tool-call trace enabled
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 && (
              <div className="text-center py-12 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-semibold text-stone-800">
                    Hi {user.name}! What are you craving?
                  </h2>
                  <p className="text-sm text-stone-500 mt-1">
                    I&apos;ll respect your {user.diet} diet
                    {user.allergens.length > 0
                      ? ` and avoid ${user.allergens.join(", ")}`
                      : ""}
                    .
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {[
                    "Order something spicy under ₹300 that arrives in 30 mins",
                    "Show me top rated South Indian places",
                    "Find a quick lunch under ₹250",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => append({ role: "user", content: prompt })}
                      className="text-xs px-3 py-1.5 rounded-full bg-stone-100 hover:bg-orange-50 hover:text-orange-700 text-stone-700 border border-stone-200 transition cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? "bg-orange-500 text-white"
                      : "bg-stone-100 text-stone-800"
                  }`}
                >
                  {/* Tool Call Trace (G1) */}
                  {m.toolInvocations && m.toolInvocations.length > 0 && (
                    <div className="mb-2 space-y-1.5">
                      {m.toolInvocations.map((inv) => (
                        <div
                          key={inv.toolCallId}
                          className="text-xs bg-white/90 border border-stone-200 rounded-lg px-2.5 py-1.5 text-stone-600 flex items-center gap-2"
                        >
                          <Wrench className="w-3 h-3 text-orange-500 shrink-0" />
                          <span className="font-mono font-semibold text-stone-800">
                            {inv.toolName}
                          </span>
                          <span className="text-stone-400 truncate">
                            {JSON.stringify(inv.args)}
                          </span>
                          {inv.state === "result" && (
                            <CheckCircle2 className="w-3 h-3 text-emerald-500 ml-auto shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {m.content}
                  </div>
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-stone-100 text-stone-500 rounded-2xl px-4 py-2.5 text-xs">
                  Genie is thinking...
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-stone-100 flex gap-2"
          >
            <input
              value={input}
              onChange={handleInputChange}
              placeholder="Ask Genie to find food, edit cart, or place order..."
              className="flex-1 px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* Right Column: Live Cart & Order Tracker */}
        <aside className="space-y-6">
          {/* Live Cart Panel */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-orange-500" />
                <h2 className="font-semibold text-sm text-stone-800">
                  Live Cart
                </h2>
              </div>
              {cart && cart.items.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCart}
                  className="text-xs text-stone-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            {!cart || cart.items.length === 0 ? (
              <p className="text-xs text-stone-400 py-6 text-center">
                Your cart is empty. Ask Genie to add dishes!
              </p>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-medium text-orange-600 bg-orange-50 px-2.5 py-1 rounded-md inline-block">
                  {cart.restaurantName}
                </div>
                <div className="divide-y divide-stone-100">
                  {cart.items.map((item) => (
                    <div
                      key={item.dishId}
                      className="py-2 flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-stone-800 truncate">
                          {item.dishName}
                        </p>
                        <p className="text-xs text-stone-500">
                          ₹{item.price} × {item.quantity}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateCartQty(item.dishId, item.quantity - 1)
                          }
                          className="w-6 h-6 rounded bg-stone-100 hover:bg-stone-200 text-xs font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="text-xs w-4 text-center">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateCartQty(item.dishId, item.quantity + 1)
                          }
                          className="w-6 h-6 rounded bg-stone-100 hover:bg-stone-200 text-xs font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-stone-100 space-y-1 text-xs text-stone-600">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>₹{cart.subtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery Fee</span>
                    <span>
                      {cart.deliveryFee === 0 ? "FREE" : `₹${cart.deliveryFee}`}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-stone-900 pt-1">
                    <span>Total</span>
                    <span>₹{cart.totalAmount}</span>
                  </div>
                </div>

                {cart.exceedsHighValueThreshold && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Order exceeds ₹2,000. Genie will ask for explicit
                      confirmation.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Order Tracker */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5">
            <div className="flex items-center gap-2 mb-4">
              <Package className="w-4 h-4 text-orange-500" />
              <h2 className="font-semibold text-sm text-stone-800">
                Live Orders
              </h2>
            </div>

            {orders.length === 0 ? (
              <p className="text-xs text-stone-400 py-4 text-center">
                No orders yet.
              </p>
            ) : (
              <div className="space-y-4">
                {orders.slice(0, 3).map((order) => {
                  const stageIdx = ORDER_STAGES.indexOf(order.status);
                  const isCancelled = order.status === "CANCELLED";
                  return (
                    <div
                      key={order.id}
                      className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-stone-800">
                          {order.id}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            isCancelled
                              ? "bg-red-100 text-red-700"
                              : order.status === "DELIVERED"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-orange-100 text-orange-700"
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-stone-700">
                        {order.restaurantName} · ₹{order.totalAmount}
                      </p>
                      <div className="flex items-center gap-1 text-[11px] text-stone-500">
                        <Clock className="w-3 h-3" />
                        <span>ETA {order.etaMinutes} mins</span>
                      </div>

                      {!isCancelled && (
                        <div className="grid grid-cols-5 gap-1 pt-1">
                          {ORDER_STAGES.map((st, idx) => (
                            <div
                              key={st}
                              className={`h-1.5 rounded-full ${
                                idx <= stageIdx
                                  ? "bg-orange-500"
                                  : "bg-stone-200"
                              }`}
                              title={st}
                            />
                          ))}
                        </div>
                      )}

                      {order.status !== "DELIVERED" && !isCancelled && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(order.id)}
                          className="text-[11px] text-red-600 hover:underline flex items-center gap-1 pt-1 cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" /> Cancel order
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center gap-2 mb-4">
              <User className="w-4 h-4 text-orange-500" />
              <h3 className="font-bold text-stone-900">Edit Profile</h3>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  City
                </label>
                <select
                  value={user.city}
                  onChange={(e) => setUser({ ...user, city: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                >
                  <option>Bengaluru</option>
                  <option>Mumbai</option>
                  <option>Delhi</option>
                  <option>Hyderabad</option>
                  <option>Chennai</option>
                  <option>Pune</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Diet
                </label>
                <select
                  value={user.diet}
                  onChange={(e) =>
                    setUser({
                      ...user,
                      diet: e.target.value as UserProfile["diet"],
                    })
                  }
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                >
                  <option value="veg">Veg</option>
                  <option value="jain">Jain</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="nonveg">Non-Veg</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Allergens (comma-separated)
                </label>
                <input
                  type="text"
                  value={user.allergens.join(", ")}
                  onChange={(e) =>
                    setUser({
                      ...user,
                      allergens: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Budget (₹)
                </label>
                <input
                  type="number"
                  value={user.budget}
                  onChange={(e) =>
                    setUser({ ...user, budget: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-orange-500 text-white rounded-lg hover:bg-orange-600 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
