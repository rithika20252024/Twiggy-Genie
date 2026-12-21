import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const results = searchRestaurants(user, {
    city: searchParams.get("city") || undefined,
    cuisine: searchParams.get("cuisine") || undefined,
    query: searchParams.get("query") || undefined,
    minRating: searchParams.get("minRating")
      ? Number(searchParams.get("minRating"))
      : undefined,
    maxEtaMinutes: searchParams.get("maxEtaMinutes")
      ? Number(searchParams.get("maxEtaMinutes"))
      : undefined,
    maxPrice: searchParams.get("maxPrice")
      ? Number(searchParams.get("maxPrice"))
      : undefined,
    vegOnly: searchParams.get("vegOnly") === "true",
    openOnly: searchParams.get("openOnly") !== "false",
  });
  return NextResponse.json({ restaurants: results });
}
