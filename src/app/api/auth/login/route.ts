import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { signToken, toPublicUser } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    const store = getStore();
    const user = store.usersByEmail.get(email);
    if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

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
      { error: "Login failed", details: String(err) },
      { status: 400 }
    );
  }
}
