import { NextResponse, type NextRequest } from "next/server";
import { alphaAllowedHost } from "./ai/alpha-access";

export function proxy(request: NextRequest) {
  if (!alphaAllowedHost(request.headers)) return NextResponse.next();

  if (request.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL("/alpha", request.url), {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  return NextResponse.next({ headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
}

export const config = {
  matcher: ["/", "/alpha", "/workflow-test", "/api/workflow-test", "/api/openrouter-test"],
};
