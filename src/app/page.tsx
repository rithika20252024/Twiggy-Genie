"use client";

import { useChat } from "ai/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  IndianRupee,
  LogOut,
  MapPin,
  Minus,
  Package,
  Plus,
  Send,
  Settings,
  ShoppingCart,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wrench,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

/* ── Types ── */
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

const ORDER_STAGES = ["PLACED","ACCEPTED","PREPARING","OUT_FOR_DELIVERY","DELIVERED"];
const DIET_COLORS: Record<string, string> = {
  veg: "bg-green-100 text-green-700",
  jain: "bg-emerald-100 text-emerald-700",
  eggetarian: "bg-yellow-100 text-yellow-700",
  nonveg: "bg-red-100 text-red-700",
};
const DIET_LABEL: Record<string, string> = {
  veg: "🌿 Veg", jain: "🌱 Jain", eggetarian: "🥚 Eggetarian", nonveg: "🍗 Non-Veg",
};

const QUICK_PROMPTS = [
  "🌶️ Something spicy under ₹300 in 30 mins",
  "🍛 Best rated South Indian near me",
  "🥗 Light jain lunch options",
  "🍜 Quick dinner under ₹250",
];

/* ── Main component ── */
export default function Home() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  /* auth form */
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<UserProfile["diet"]>("veg");
  const [allergensInput, setAllergensInput] = useState("");
  const [budget, setBudget] = useState(500);

  /* panels */
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCart, setShowCart] = useState(true);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});

  /* data */
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const fetchProfile = useCallback(async () => {
    try {
      const r = await fetch("/api/profile");
      if (r.ok) setUser((await r.json()).user);
      else setUser(null);
    } catch { setUser(null); }
    finally { setAuthLoading(false); }
  }, []);

  const fetchCart = useCallback(async () => {
    const r = await fetch("/api/cart");
    if (r.ok) setCart((await r.json()).cart);
  }, []);

  const fetchOrders = useCallback(async () => {
    const r = await fetch("/api/orders");
    if (r.ok) setOrders((await r.json()).orders || []);
  }, []);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);
  useEffect(() => { if (user) { fetchCart(); fetchOrders(); } }, [user, fetchCart, fetchOrders]);

  /* live order polling */
  useEffect(() => {
    if (!user) return;
    const active = orders.some(o => o.status !== "DELIVERED" && o.status !== "CANCELLED");
    if (!active) return;
    const t = setInterval(fetchOrders, 4000);
    return () => clearInterval(t);
  }, [user, orders, fetchOrders]);

  /* scroll to bottom on new message */
  const { messages, input, handleInputChange, handleSubmit, isLoading, append } = useChat({
    api: "/api/chat",
    onFinish: () => { fetchCart(); fetchOrders(); },
  });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  /* ── Auth ── */
  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);
    const ep = authMode === "login" ? "/api/auth/login" : "/api/auth/signup";
    const payload = authMode === "login"
      ? { email, password }
      : { email, password, name, city, diet,
          allergens: allergensInput.split(",").map(s=>s.trim()).filter(Boolean),
          budget: Number(budget) };
    try {
      const r = await fetch(ep, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload) });
      const d = await r.json();
      if (!r.ok) { setAuthError(d.error || "Authentication failed"); return; }
      setUser(d.user);
    } finally { setAuthSubmitting(false); }
  }

  async function handleDemoLogin(demoEmail: string) {
    setAuthError(""); setAuthSubmitting(true);
    try {
      const r = await fetch("/api/auth/login", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({email:demoEmail,password:"demo1234"}) });
      const d = await r.json();
      if (r.ok) setUser(d.user); else setAuthError(d.error || "Demo login failed");
    } finally { setAuthSubmitting(false); }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method:"POST" });
    setUser(null); setCart(null); setOrders([]);
  }

  async function handleCartQty(dishId: string, qty: number) {
    await fetch("/api/cart", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({dishId, quantity:qty}) });
    fetchCart();
  }

  async function handleClearCart() {
    await fetch("/api/cart", { method:"DELETE" });
    fetchCart();
  }

  async function handleCancelOrder(id: string) {
    await fetch(`/api/orders/${id}`, { method:"DELETE" });
    fetchOrders();
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const r = await fetch("/api/profile", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ city:user.city, address:user.address, diet:user.diet, allergens:user.allergens, budget:Number(user.budget) }) });
    if (r.ok) { setUser((await r.json()).user); setShowProfileModal(false); }
  }

  /* ── Loading ── */
  if (authLoading) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{background:"var(--bg)"}}>
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg" style={{background:"var(--brand)"}}>
        <Sparkles className="w-7 h-7 text-white" />
      </div>
      <div className="flex gap-1.5">
        <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
      </div>
    </div>
  );

  /* ── Auth Screen ── */
  if (!user) return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{background:"linear-gradient(135deg, #fff8f6 0%, #f7f6f3 50%, #f0f4ff 100%)"}}>
      {/* Decorative blobs */}
      <div className="fixed top-0 right-0 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none" style={{background:"var(--brand)",transform:"translate(40%,-40%)"}} />
      <div className="fixed bottom-0 left-0 w-80 h-80 rounded-full opacity-10 blur-3xl pointer-events-none" style={{background:"#4f46e5",transform:"translate(-40%,40%)"}} />

      <div className="w-full max-w-md anim-scale-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl shadow-xl mb-4" style={{background:"var(--brand)"}}>
            <Sparkles className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight" style={{color:"var(--text)"}}>Twiggy Genie</h1>
          <p className="mt-1 text-sm" style={{color:"var(--muted)"}}>AI food ordering · Powered by MCP</p>
        </div>

        {/* Card */}
        <div className="rounded-3xl shadow-2xl p-8" style={{background:"var(--card)",border:"1px solid var(--border)"}}>
          {/* Tab switcher */}
          <div className="flex p-1 rounded-xl mb-6" style={{background:"var(--bg)"}}>
            {(["login","signup"] as const).map(m => (
              <button key={m} type="button" onClick={()=>setAuthMode(m)}
                className="flex-1 py-2 text-sm font-semibold rounded-lg cursor-pointer"
                style={authMode===m ? {background:"var(--card)",color:"var(--text)",boxShadow:"0 1px 4px rgba(0,0,0,0.1)"} : {color:"var(--muted)"}}>
                {m === "login" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          {authError && (
            <div className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center gap-2" style={{background:"#fff0ef",color:"#c0392b",border:"1px solid #fecaca"}}>
              <AlertTriangle className="w-4 h-4 shrink-0" />{authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === "signup" && (
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Full Name</label>
                <input type="text" required value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"
                  className="w-full px-4 py-2.5 rounded-xl text-sm" style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Email</label>
              <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"
                className="w-full px-4 py-2.5 rounded-xl text-sm" style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Password</label>
              <input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl text-sm" style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
            </div>

            {authMode === "signup" && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>City</label>
                  <select value={city} onChange={e=>setCity(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl text-sm cursor-pointer" style={{border:"1.5px solid var(--border)",background:"var(--bg)"}}>
                    {["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"].map(c=><option key={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Diet</label>
                  <select value={diet} onChange={e=>setDiet(e.target.value as UserProfile["diet"])}
                    className="w-full px-3 py-2.5 rounded-xl text-sm cursor-pointer" style={{border:"1.5px solid var(--border)",background:"var(--bg)"}}>
                    <option value="veg">🌿 Veg</option>
                    <option value="jain">🌱 Jain</option>
                    <option value="eggetarian">🥚 Eggetarian</option>
                    <option value="nonveg">🍗 Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Allergens</label>
                  <input type="text" value={allergensInput} onChange={e=>setAllergensInput(e.target.value)} placeholder="peanuts, dairy"
                    className="w-full px-3 py-2.5 rounded-xl text-sm" style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Budget (₹)</label>
                  <input type="number" value={budget} onChange={e=>setBudget(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl text-sm" style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
                </div>
              </div>
            )}

            <button type="submit" disabled={authSubmitting}
              className="w-full py-3 rounded-xl text-sm font-bold text-white cursor-pointer mt-2 flex items-center justify-center gap-2"
              style={{background:authSubmitting?"#f0a090":"var(--brand)"}}>
              {authSubmitting ? <><span className="typing-dot"/><span className="typing-dot"/><span className="typing-dot"/></> : (authMode==="login" ? "Sign in →" : "Create account →")}
            </button>
          </form>

          {/* Demo logins */}
          <div className="mt-6 pt-5" style={{borderTop:"1px solid var(--border)"}}>
            <p className="text-xs font-semibold text-center mb-3" style={{color:"var(--subtle)"}}>TRY A DEMO ACCOUNT</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                {label:"🌿 Veg · Bengaluru", email:"demo@twiggy.in"},
                {label:"🌱 Jain · Mumbai", email:"jain@twiggy.in"},
              ].map(d=>(
                <button key={d.email} type="button" onClick={()=>handleDemoLogin(d.email)} disabled={authSubmitting}
                  className="py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{background:"var(--bg)",border:"1.5px solid var(--border)",color:"var(--text)"}}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  /* ── Main App ── */
  const cartCount = cart?.items.reduce((n,i)=>n+i.quantity,0) ?? 0;
  const activeOrders = orders.filter(o=>o.status!=="DELIVERED"&&o.status!=="CANCELLED");

  return (
    <div className="min-h-screen flex flex-col" style={{background:"var(--bg)"}}>

      {/* ── Header ── */}
      <header className="sticky top-0 z-30 px-4 md:px-6 py-3 flex items-center justify-between"
        style={{background:"rgba(255,255,255,0.9)",backdropFilter:"blur(12px)",borderBottom:"1px solid var(--border)"}}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shadow-md" style={{background:"var(--brand)"}}>
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight" style={{color:"var(--text)"}}>Twiggy Genie</h1>
            <p className="text-xs" style={{color:"var(--subtle)"}}>MCP · <code className="text-xs">/mcp</code></p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Profile pill */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
            style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
            <MapPin className="w-3 h-3" style={{color:"var(--brand)"}} />
            <span style={{color:"var(--text)"}}>{user.city}</span>
            <span style={{color:"var(--border)"}}>·</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${DIET_COLORS[user.diet]}`}>{DIET_LABEL[user.diet]}</span>
            {user.allergens.length>0 && <>
              <span style={{color:"var(--border)"}}>·</span>
              <span className="text-red-600 font-semibold">No {user.allergens.join(", ")}</span>
            </>}
            <span style={{color:"var(--border)"}}>·</span>
            <IndianRupee className="w-3 h-3" style={{color:"var(--muted)"}} /><span style={{color:"var(--muted)"}}>{user.budget}</span>
          </div>

          {/* Cart toggle button */}
          <button onClick={()=>setShowCart(v=>!v)}
            className="relative p-2 rounded-xl cursor-pointer"
            style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
            <ShoppingCart className="w-4 h-4" style={{color:"var(--muted)"}} />
            {cartCount>0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center anim-scale-in"
                style={{background:"var(--brand)"}}>{cartCount}</span>
            )}
          </button>

          <button onClick={()=>setShowProfileModal(true)} className="p-2 rounded-xl cursor-pointer"
            style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
            <Settings className="w-4 h-4" style={{color:"var(--muted)"}} />
          </button>
          <button onClick={handleLogout} className="p-2 rounded-xl cursor-pointer"
            style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
            <LogOut className="w-4 h-4" style={{color:"var(--muted)"}} />
          </button>
        </div>
      </header>

      {/* ── Body ── */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 md:p-5 flex gap-4" style={{minHeight:0}}>

        {/* ── Chat panel ── */}
        <section className="flex-1 flex flex-col rounded-2xl overflow-hidden min-w-0"
          style={{background:"var(--card)",border:"1px solid var(--border)",boxShadow:"0 2px 20px rgba(0,0,0,0.05)"}}>

          {/* Chat header */}
          <div className="px-5 py-3.5 flex items-center justify-between shrink-0"
            style={{borderBottom:"1px solid var(--border)"}}>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full" style={{background:"#22c55e",boxShadow:"0 0 6px #22c55e"}} />
              <span className="font-semibold text-sm" style={{color:"var(--text)"}}>Genie</span>
              <span className="text-xs px-2 py-0.5 rounded-full" style={{background:"var(--brand-soft)",color:"var(--brand)"}}>AI Assistant</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs" style={{color:"var(--subtle)"}}>
              <Zap className="w-3 h-3" />Streaming
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center py-10 anim-fade-in">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-lg"
                  style={{background:"linear-gradient(135deg,#ff7043,#ff5722)"}}>
                  <UtensilsCrossed className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-xl font-bold mb-1" style={{color:"var(--text)"}}>
                  Hi {user.name.split(" ")[0]}! 👋
                </h2>
                <p className="text-sm mb-6 max-w-sm" style={{color:"var(--muted)"}}>
                  I&apos;ll find food that matches your {DIET_LABEL[user.diet]} diet
                  {user.allergens.length>0 ? ` and skip anything with ${user.allergens.join(", ")}` : ""}.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-md">
                  {QUICK_PROMPTS.map(p=>(
                    <button key={p} type="button" onClick={()=>append({role:"user",content:p})}
                      className="text-left text-xs px-4 py-3 rounded-xl cursor-pointer font-medium"
                      style={{background:"var(--bg)",border:"1.5px solid var(--border)",color:"var(--text)"}}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => (
              <div key={m.id} className={`flex ${m.role==="user"?"justify-end":"justify-start"} anim-fade-up`}
                style={{animationDelay:`${idx*0.02}s`}}>
                {m.role !== "user" && (
                  <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mr-2 mt-0.5"
                    style={{background:"var(--brand)"}}>
                    <Sparkles className="w-3.5 h-3.5 text-white" />
                  </div>
                )}
                <div className="max-w-[80%] space-y-1.5">
                  {/* Tool call trace */}
                  {m.toolInvocations && m.toolInvocations.length > 0 && (
                    <div className="space-y-1">
                      {m.toolInvocations.map(inv => {
                        const isOpen = expandedTools[inv.toolCallId];
                        return (
                          <div key={inv.toolCallId}
                            className="rounded-xl overflow-hidden text-xs"
                            style={{border:"1px solid var(--border)",background:"#fafaf8"}}>
                            <button type="button"
                              onClick={()=>setExpandedTools(p=>({...p,[inv.toolCallId]:!p[inv.toolCallId]}))}
                              className="w-full flex items-center gap-2 px-3 py-2 cursor-pointer"
                              style={{background:"#f5f4f0"}}>
                              <Wrench className="w-3 h-3 shrink-0" style={{color:"var(--brand)"}} />
                              <span className="font-mono font-bold" style={{color:"var(--text)"}}>{inv.toolName}</span>
                              {inv.state==="result"
                                ? <CheckCircle2 className="w-3 h-3 ml-auto" style={{color:"#22c55e"}} />
                                : <span className="ml-auto flex gap-1"><span className="typing-dot"/><span className="typing-dot"/><span className="typing-dot"/></span>}
                              <span className="ml-1" style={{color:"var(--subtle)"}}>{isOpen ? <ChevronUp className="w-3 h-3"/> : <ChevronDown className="w-3 h-3"/>}</span>
                            </button>
                            {isOpen && (
                              <div className="px-3 py-2 font-mono text-[11px] break-all" style={{color:"var(--muted)"}}>
                                <div className="mb-1"><span style={{color:"var(--subtle)"}}>args: </span>{JSON.stringify(inv.args)}</div>
                                {inv.state==="result" && <div><span style={{color:"var(--subtle)"}}>result: </span>{JSON.stringify(inv.result).slice(0,200)}{JSON.stringify(inv.result).length>200?"…":""}</div>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Message bubble */}
                  {m.content && (
                    <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                      m.role==="user" ? "rounded-tr-sm text-white" : "rounded-tl-sm"
                    }`}
                      style={m.role==="user"
                        ? {background:"var(--brand)",color:"white"}
                        : {background:"var(--bg)",color:"var(--text)",border:"1px solid var(--border)"}}>
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start anim-fade-in">
                <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mr-2 mt-0.5"
                  style={{background:"var(--brand)"}}>
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                </div>
                <div className="px-4 py-3 rounded-2xl rounded-tl-sm"
                  style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
                  <span className="typing-dot"/><span className="typing-dot"/><span className="typing-dot"/>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="p-3 md:p-4 shrink-0"
            style={{borderTop:"1px solid var(--border)"}}>
            <div className="flex gap-2 items-end">
              <input value={input} onChange={handleInputChange}
                placeholder="Ask Genie to find food, edit your cart, or place an order..."
                className="flex-1 px-4 py-3 rounded-xl text-sm resize-none"
                style={{background:"var(--bg)",border:"1.5px solid var(--border)",color:"var(--text)"}} />
              <button type="submit" disabled={isLoading || !input.trim()}
                className="p-3 rounded-xl cursor-pointer shrink-0 flex items-center justify-center"
                style={{background:isLoading||!input.trim()?"var(--border)":"var(--brand)"}}>
                <Send className="w-4 h-4 text-white" />
              </button>
            </div>
          </form>
        </section>

        {/* ── Right sidebar ── */}
        {showCart && (
          <aside className="w-72 xl:w-80 shrink-0 flex flex-col gap-4 anim-slide-right hidden lg:flex">

            {/* Live Cart */}
            <div className="rounded-2xl overflow-hidden" style={{background:"var(--card)",border:"1px solid var(--border)",boxShadow:"0 2px 20px rgba(0,0,0,0.05)"}}>
              <div className="px-4 py-3 flex items-center justify-between" style={{borderBottom:"1px solid var(--border)"}}>
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4" style={{color:"var(--brand)"}} />
                  <span className="font-bold text-sm" style={{color:"var(--text)"}}>Cart</span>
                  {cartCount>0 && <span className="text-xs font-bold px-1.5 py-0.5 rounded-full text-white" style={{background:"var(--brand)"}}>{cartCount}</span>}
                </div>
                {cart && cart.items.length>0 && (
                  <button onClick={handleClearCart} className="text-xs cursor-pointer flex items-center gap-1" style={{color:"var(--subtle)"}}>
                    <Trash2 className="w-3 h-3"/>Clear
                  </button>
                )}
              </div>

              <div className="p-4">
                {!cart || cart.items.length===0 ? (
                  <div className="text-center py-6">
                    <ShoppingCart className="w-8 h-8 mx-auto mb-2" style={{color:"var(--border)"}} />
                    <p className="text-xs" style={{color:"var(--subtle)"}}>Your cart is empty</p>
                    <p className="text-xs mt-0.5" style={{color:"var(--subtle)"}}>Ask Genie to add dishes</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-xs font-bold px-2.5 py-1.5 rounded-lg inline-block" style={{background:"var(--brand-soft)",color:"var(--brand)"}}>
                      {cart.restaurantName}
                    </div>

                    <div className="space-y-2">
                      {cart.items.map(item=>(
                        <div key={item.dishId} className="flex items-center gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate" style={{color:"var(--text)"}}>{item.dishName}</p>
                            <p className="text-xs" style={{color:"var(--muted)"}}>₹{item.price}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={()=>handleCartQty(item.dishId,item.quantity-1)}
                              className="w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer"
                              style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
                              <Minus className="w-3 h-3" style={{color:"var(--muted)"}} />
                            </button>
                            <span className="w-5 text-center text-xs font-bold" style={{color:"var(--text)"}}>{item.quantity}</span>
                            <button onClick={()=>handleCartQty(item.dishId,item.quantity+1)}
                              className="w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer"
                              style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
                              <Plus className="w-3 h-3" style={{color:"var(--muted)"}} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 space-y-1.5" style={{borderTop:"1px solid var(--border)"}}>
                      <div className="flex justify-between text-xs" style={{color:"var(--muted)"}}>
                        <span>Subtotal</span><span>₹{cart.subtotal}</span>
                      </div>
                      <div className="flex justify-between text-xs" style={{color:"var(--muted)"}}>
                        <span>Delivery</span>
                        <span style={{color:cart.deliveryFee===0?"#22c55e":"var(--muted)"}}>{cart.deliveryFee===0?"FREE":"₹"+cart.deliveryFee}</span>
                      </div>
                      <div className="flex justify-between text-sm font-bold pt-1" style={{color:"var(--text)"}}>
                        <span>Total</span><span>₹{cart.totalAmount}</span>
                      </div>
                    </div>

                    {cart.exceedsHighValueThreshold && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl text-xs"
                        style={{background:"#fffbeb",border:"1px solid #fde68a",color:"#92400e"}}>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5"/>
                        High-value order (&gt;₹2,000) — Genie will ask you to confirm.
                      </div>
                    )}
                    {!cart.exceedsHighValueThreshold && cart.exceedsUserBudget && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl text-xs"
                        style={{background:"#fff7ed",border:"1px solid #fed7aa",color:"#9a3412"}}>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5"/>
                        Over your ₹{cart.items[0]&&cart.totalAmount} budget.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Live Orders */}
            <div className="rounded-2xl overflow-hidden" style={{background:"var(--card)",border:"1px solid var(--border)",boxShadow:"0 2px 20px rgba(0,0,0,0.05)"}}>
              <div className="px-4 py-3 flex items-center gap-2" style={{borderBottom:"1px solid var(--border)"}}>
                <Package className="w-4 h-4" style={{color:"var(--brand)"}} />
                <span className="font-bold text-sm" style={{color:"var(--text)"}}>Live Orders</span>
                {activeOrders.length>0 && (
                  <span className="ml-auto flex items-center gap-1 text-xs" style={{color:"#22c55e"}}>
                    <span className="w-1.5 h-1.5 rounded-full inline-block" style={{background:"#22c55e",boxShadow:"0 0 4px #22c55e"}} />
                    Live
                  </span>
                )}
              </div>

              <div className="p-4">
                {orders.length===0 ? (
                  <div className="text-center py-5">
                    <Package className="w-8 h-8 mx-auto mb-2" style={{color:"var(--border)"}} />
                    <p className="text-xs" style={{color:"var(--subtle)"}}>No orders yet</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.slice(0,3).map(order=>{
                      const stageIdx = ORDER_STAGES.indexOf(order.status);
                      const isCancelled = order.status==="CANCELLED";
                      const isDelivered = order.status==="DELIVERED";
                      return (
                        <div key={order.id} className="p-3 rounded-xl anim-fade-up"
                          style={{background:"var(--bg)",border:"1px solid var(--border)"}}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono text-xs font-bold" style={{color:"var(--text)"}}>{order.id}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isCancelled ? "bg-red-100 text-red-700"
                              : isDelivered ? "bg-green-100 text-green-700"
                              : "text-white"
                            }`} style={!isCancelled&&!isDelivered?{background:"var(--brand)"}:{}}>
                              {order.status.replace(/_/g," ")}
                            </span>
                          </div>
                          <p className="text-xs font-medium mb-1" style={{color:"var(--muted)"}}>{order.restaurantName}</p>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold" style={{color:"var(--text)"}}>₹{order.totalAmount}</span>
                            <span className="flex items-center gap-1 text-xs" style={{color:"var(--subtle)"}}>
                              <Clock className="w-3 h-3"/>{order.etaMinutes}m
                            </span>
                          </div>
                          {!isCancelled && (
                            <div className="flex gap-0.5 mb-2">
                              {ORDER_STAGES.map((_,i)=>(
                                <div key={i} className="flex-1 h-1.5 rounded-full"
                                  style={{background:i<=stageIdx?"var(--brand)":"var(--border)",transition:"background 0.5s"}} />
                              ))}
                            </div>
                          )}
                          {!isDelivered && !isCancelled && (
                            <button onClick={()=>handleCancelOrder(order.id)}
                              className="text-[11px] cursor-pointer flex items-center gap-1 mt-1"
                              style={{color:"#ef4444"}}>
                              <XCircle className="w-3 h-3"/>Cancel
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </main>

      {/* ── Profile Modal ── */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{background:"rgba(0,0,0,0.5)",backdropFilter:"blur(4px)"}}>
          <div className="w-full max-w-md rounded-2xl p-6 anim-scale-in"
            style={{background:"var(--card)",border:"1px solid var(--border)",boxShadow:"0 20px 60px rgba(0,0,0,0.2)"}}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-bold text-base" style={{color:"var(--text)"}}>Edit Profile</h3>
              <button onClick={()=>setShowProfileModal(false)} className="p-1 rounded-lg cursor-pointer" style={{color:"var(--muted)"}}>
                <X className="w-5 h-5"/>
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>City</label>
                <select value={user.city} onChange={e=>setUser({...user,city:e.target.value})}
                  className="w-full px-3 py-2.5 rounded-xl text-sm cursor-pointer"
                  style={{border:"1.5px solid var(--border)",background:"var(--bg)"}}>
                  {["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"].map(c=><option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Address</label>
                <input type="text" value={user.address} onChange={e=>setUser({...user,address:e.target.value})}
                  className="w-full px-3 py-2.5 rounded-xl text-sm"
                  style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Diet</label>
                  <select value={user.diet} onChange={e=>setUser({...user,diet:e.target.value as UserProfile["diet"]})}
                    className="w-full px-3 py-2.5 rounded-xl text-sm cursor-pointer"
                    style={{border:"1.5px solid var(--border)",background:"var(--bg)"}}>
                    <option value="veg">🌿 Veg</option>
                    <option value="jain">🌱 Jain</option>
                    <option value="eggetarian">🥚 Eggetarian</option>
                    <option value="nonveg">🍗 Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Budget (₹)</label>
                  <input type="number" value={user.budget} onChange={e=>setUser({...user,budget:Number(e.target.value)})}
                    className="w-full px-3 py-2.5 rounded-xl text-sm"
                    style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{color:"var(--muted)"}}>Allergens (comma-separated)</label>
                <input type="text" value={user.allergens.join(", ")}
                  onChange={e=>setUser({...user,allergens:e.target.value.split(",").map(s=>s.trim()).filter(Boolean)})}
                  className="w-full px-3 py-2.5 rounded-xl text-sm"
                  style={{border:"1.5px solid var(--border)",background:"var(--bg)"}} />
              </div>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={()=>setShowProfileModal(false)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
                  style={{background:"var(--bg)",border:"1.5px solid var(--border)",color:"var(--muted)"}}>
                  Cancel
                </button>
                <button type="submit"
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
                  style={{background:"var(--brand)"}}>
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
