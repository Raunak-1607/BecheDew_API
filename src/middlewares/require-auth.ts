import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

// Verifies the BetterAuth JWT sent by the Next.js client.
export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const [scheme, token] = req.headers.authorization?.split(" ") ?? [];
  if (scheme !== "Bearer" || !token) {
    res.status(401).send({ success: false, message: "Please sign in." });
    return;
  }

  // Read here, after dotenv has loaded.
  const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

  try {
    jwks ??= createRemoteJWKSet(new URL("/api/auth/jwks", clientUrl));
    const { payload } = await jwtVerify(token, jwks, {
      issuer: clientUrl,
      audience: clientUrl,
    });
    if (!payload.sub) throw new Error("Token has no subject.");
    res.locals.userId = payload.sub;
  } catch {
    res.status(401).send({ success: false, message: "Please sign in again." });
    return;
  }

  next();
};
