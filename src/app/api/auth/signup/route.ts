import crypto from "crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { signToken, toPublicUser } from "@/lib/auth";
import { getCityCoords, getStore } from "@/lib/store";
import { DietType, UserProfile } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || email.split("@")[0] || "User").trim();

    if (!email || !password || password.length < 4) {
      return NextResponse.json(
        { error: "Valid email and password (min 4 chars) are required." },
        { status: 400 }
      );
    }

    const store = getStore();
    if (store.usersByEmail.has(email)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const city = String(body.city || "Bengaluru").trim();
    const coords = getCityCoords(city);
    const diet: DietType = ["veg", "jain", "eggetarian", "nonveg"].includes(
      body.diet
    )
      ? body.diet
      : "veg";
    const allergens: string[] = Array.isArray(body.allergens)
      ? body.allergens.map((a: unknown) => String(a).trim()).filter(Boolean)
      : [];
    const budget = Number(body.budget) > 0 ? Number(body.budget) : 500;
    const address = String(body.address || `${city} Center`).trim();

    const user: UserProfile = {
      id: `user_${crypto.randomBytes(6).toString("hex")}`,
      email,
      name,
      passwordHash: bcrypt.hashSync(password, 8),
      city,
      address,
      lat: coords.lat,
      lng: coords.lng,
      diet,
      allergens,
      budget,
      createdAt: new Date().toISOString(),
    };

    store.users.set(user.id, user);
    store.usersByEmail.set(user.email, user);

    const token = await signToken(user.id);
    const res = NextResponse.json({ user: toPublicUser(user), token });
    res.cookies.set("twiggy_token", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: "Signup failed", details: String(err) },
      { status: 400 }
    );
  }
}
