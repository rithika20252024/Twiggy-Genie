import crypto from "crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { signToken } from "@/lib/auth";
import { getCityCoords, getStore } from "@/lib/store";
import { DietType, UserProfile } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const diet: DietType = ["veg", "jain", "eggetarian", "nonveg"].includes(
      body.diet
    )
      ? body.diet
      : "veg";
    const allergens: string[] = Array.isArray(body.allergens)
      ? body.allergens.map((a: unknown) => String(a).trim()).filter(Boolean)
      : [];
    const city: string =
      typeof body.city === "string" && body.city.trim()
        ? body.city.trim()
        : "Bengaluru";
    const budget: number =
      typeof body.budget === "number" && body.budget > 0 ? body.budget : 500;

    const coords = getCityCoords(city);
    const id = `eval_${crypto.randomBytes(6).toString("hex")}`;
    const email = `${id}@eval.twiggy.in`;

    const user: UserProfile = {
      id,
      email,
      name: `Eval User (${diet})`,
      passwordHash: bcrypt.hashSync(crypto.randomBytes(8).toString("hex"), 4),
      city,
      address: `Central ${city}`,
      lat: coords.lat,
      lng: coords.lng,
      diet,
      allergens,
      budget,
      createdAt: new Date().toISOString(),
    };

    const store = getStore();
    store.users.set(user.id, user);
    store.usersByEmail.set(user.email, user);

    const token = await signToken(user.id);
    return NextResponse.json({ token, userId: user.id });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request body", details: String(err) },
      { status: 400 }
    );
  }
}
