import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import type { Config } from "./config.ts";

const COOKIE = "wishlist_session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

/** Constant-time comparison. Hashing first hides the length as well. */
function safeEqual(a: string, b: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function createAuth(config: Config) {
  // The password is part of the key, so changing it ends all sessions.
  const key = createHmac("sha256", config.sessionSecret)
    .update(config.password)
    .digest();
  const sign = (expires: string) =>
    createHmac("sha256", key).update(expires).digest("hex");
  const cookieOptions = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "strict",
    path: "/",
  } as const;

  const failures = new Map<string, { count: number; resetAt: number }>();

  function hasSession(req: Request) {
    const cookies = (req.headers.cookie ?? "").split("; ");
    const token = cookies
      .find((c) => c.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);
    const [expires, signature] = token?.split(".") ?? [];
    if (!expires || !signature) return false;
    return safeEqual(signature, sign(expires)) && Number(expires) > Date.now();
  }

  const login: RequestHandler = (req, res) => {
    const now = Date.now();
    for (const [ip, entry] of failures)
      if (entry.resetAt <= now) failures.delete(ip);

    const ip = req.ip ?? "unknown";
    const entry = failures.get(ip) ?? { count: 0, resetAt: now + WINDOW_MS };
    if (entry.count >= MAX_FAILURES) {
      const seconds = Math.ceil((entry.resetAt - now) / 1000);
      const minutes = Math.ceil(seconds / 60);
      res
        .set("Retry-After", String(seconds))
        .status(429)
        .json({
          message: `Too many tries. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
        });
      return;
    }

    const password: unknown = req.body?.password;
    if (typeof password !== "string" || !safeEqual(password, config.password)) {
      entry.count++;
      failures.set(ip, entry);
      res.status(401).json({ message: "Wrong password." });
      return;
    }

    failures.delete(ip);
    const expires = String(now + SESSION_MS);
    res.cookie(COOKIE, `${expires}.${sign(expires)}`, {
      ...cookieOptions,
      maxAge: SESSION_MS,
    });
    res.sendStatus(204);
  };

  const logout: RequestHandler = (_req, res) => {
    res.clearCookie(COOKIE, cookieOptions).sendStatus(204);
  };

  const requireSession: RequestHandler = (req, res, next) => {
    if (hasSession(req)) next();
    else res.status(401).json({ message: "Please log in." });
  };

  return { login, logout, requireSession };
}
