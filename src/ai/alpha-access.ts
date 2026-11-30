export function alphaEnabled() {
  return process.env.NODE_ENV === "production" && process.env.VERCEL_ENV === "preview" &&
    process.env.ALPHA_ENABLED === "1";
}

// Vercel Authentication covers the generated Preview addresses. Do not serve
// the Alpha on custom domains, which may be excluded from project protection.
export function alphaAllowedHost(headers: Pick<Headers, "get">) {
  const host = headers.get("host");
  return alphaEnabled() && !!host && host.endsWith(".vercel.app") &&
    (host === process.env.VERCEL_URL || host === process.env.VERCEL_BRANCH_URL);
}

export function alphaSameOrigin(request: Request) {
  return request.headers.get("origin") === "https://" + request.headers.get("host");
}
