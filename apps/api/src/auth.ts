import jwt from "jsonwebtoken";
import type { Role } from "./types";

export function signAccessToken(user: { id: string; role: Role }) {
  return jwt.sign(user, process.env.JWT_SECRET || "development-only-secret", { expiresIn: "15m" });
}

export function verifyAccessToken(token: string) {
  return jwt.verify(token, process.env.JWT_SECRET || "development-only-secret") as { id: string; role: Role };
}
