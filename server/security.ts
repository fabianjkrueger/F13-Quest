/** HTTP hardening: security headers and a small per-client rate limiter (no extra dependencies). */
import type { NextFunction, Request, Response } from "express";

/** Headers for every response. The CSP allows only same-origin scripts, styles, fonts and API calls. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.set({
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      // inline style attributes are set by the game loop (positions, transforms)
      "style-src 'self' 'unsafe-inline'",
      // generated sprites are shown from blob: URLs, pixel art from data: URLs
      "img-src 'self' blob: data:",
      "font-src 'self'",
      "connect-src 'self'",
      // spoken lines are played from blob: URLs
      "media-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  });
  next();
}

/** Fixed-window counter per key: `take(key)` returns the seconds to wait, or 0 when allowed. */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return {
    take(key: string): number {
      const now = Date.now();
      let entry = hits.get(key);
      if (!entry || now >= entry.reset) {
        entry = { count: 0, reset: now + windowMs };
        hits.set(key, entry);
      }
      if (hits.size > 10_000) for (const [k, v] of hits) if (now >= v.reset) hits.delete(k);
      return ++entry.count > max ? Math.ceil((entry.reset - now) / 1000) : 0;
    },
  };
}

export function sendRateLimited(res: Response, retryAfter: number) {
  res.set("Retry-After", String(retryAfter));
  res.status(429).json({ error: { code: "rate_limited", message: "Too many requests; try again shortly." } });
}

/** Middleware: at most `max` requests per `windowMs` per client IP (abuse guard). */
export function rateLimit(max: number, windowMs: number) {
  const limiter = createLimiter(max, windowMs);
  return (req: Request, res: Response, next: NextFunction) => {
    const wait = limiter.take(req.ip ?? "unknown");
    if (wait) return sendRateLimited(res, wait);
    next();
  };
}
