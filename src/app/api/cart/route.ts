import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import {
  addToCart,
  clearCart,
  updateCartItem,
  viewCart,
} from "@/lib/commerce";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ cart: viewCart(user) });
}

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const result = addToCart(
    user,
    String(body.dishId || ""),
    Number(body.quantity || 1),
    Boolean(body.replaceCart)
  );
  if ("error" in result) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}

export async function PATCH(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const result = updateCartItem(
    user,
    String(body.dishId || ""),
    Number(body.quantity ?? 0)
  );
  if ("error" in result) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}

export async function DELETE(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  clearCart(user.id);
  return NextResponse.json({ cart: viewCart(user) });
}
