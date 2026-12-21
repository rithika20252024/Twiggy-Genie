import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getStore } from "./store";
import { PublicUser, UserProfile } from "./types";

const SECRET_KEY = new TextEncoder().encode(
  process.env.JWT_SECRET || "twiggy-genie-dev-secret-change-in-production"
);

export async function signToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET_KEY);
}

export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export function toPublicUser(user: UserProfile): PublicUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...pub } = user;
  return pub;
}

export async function getUserFromRequest(
  req: Request
): Promise<UserProfile | null> {
  const authHeader = req.headers.get("authorization");
  let token: string | null = null;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  } else {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get("twiggy_token")?.value ?? null;
    } catch {
      token = null;
    }
  }

  if (!token) return null;
  const userId = await verifyToken(token);
  if (!userId) return null;

  const store = getStore();
  return store.users.get(userId) ?? null;
}
