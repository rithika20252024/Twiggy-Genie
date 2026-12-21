import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { listUserOrders, placeOrder, previewOrder } from "@/lib/commerce";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ orders: listUserOrders(user) });
}

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  if (body.action === "preview") {
    const preview = previewOrder(user);
    if ("error" in preview) {
      return NextResponse.json(preview, { status: 400 });
    }
    return NextResponse.json(preview);
  }
  const result = placeOrder(
    user,
    String(body.confirmationId || ""),
    Boolean(body.confirmHighValue)
  );
  if ("error" in result) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
