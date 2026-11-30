import { createHash, timingSafeEqual } from "node:crypto";

export function alphaEnabled() {
  return process.env.NODE_ENV === "production" && process.env.VERCEL_ENV === "preview" &&
    process.env.ALPHA_ENABLED === "1";
}

export function alphaAuthorized(headers: Pick<Headers, "get">) {
  const password = process.env.ALPHA_PASSWORD;
  const auth = headers.get("authorization");
  if (!alphaEnabled() || !password || password.length < 24 || /[\r\n]/.test(password) ||
      !auth?.startsWith("Basic ") || auth.length > 1024) return false;
  const expected = createHash("sha256").update("alpha:" + password).digest();
  const provided = createHash("sha256").update(Buffer.from(auth.slice(6), "base64")).digest();
  return timingSafeEqual(expected, provided);
}

export function alphaSameOrigin(request: Request) {
  const host = request.headers.get("host");
  if (!host) return false;
  return request.headers.get("origin") === "https://" + host;
}

export function alphaChallenge() {
  return new Response(null, {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Business to SQL Alpha", charset="UTF-8"', "Cache-Control": "private, no-store" },
  });
}
