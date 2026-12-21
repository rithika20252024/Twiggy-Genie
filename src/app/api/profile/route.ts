import { NextResponse } from "next/server";
import { getUserFromRequest, toPublicUser } from "@/lib/auth";
import { getCityCoords } from "@/lib/store";
import { DietType } from "@/lib/types";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ user: toPublicUser(user) });
}

export async function PATCH(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    if (typeof body.name === "string" && body.name.trim()) {
      user.name = body.name.trim();
    }
    if (typeof body.city === "string" && body.city.trim()) {
      user.city = body.city.trim();
      const coords = getCityCoords(user.city);
      user.lat = coords.lat;
      user.lng = coords.lng;
    }
    if (typeof body.address === "string" && body.address.trim()) {
      user.address = body.address.trim();
    }
    if (["veg", "jain", "eggetarian", "nonveg"].includes(body.diet)) {
      user.diet = body.diet as DietType;
    }
    if (Array.isArray(body.allergens)) {
      user.allergens = body.allergens
        .map((a: unknown) => String(a).trim())
        .filter(Boolean);
    }
    if (typeof body.budget === "number" && body.budget > 0) {
      user.budget = body.budget;
    }
    return NextResponse.json({ user: toPublicUser(user) });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid update", details: String(err) },
      { status: 400 }
    );
  }
}
