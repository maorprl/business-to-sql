import { NextResponse, type NextRequest } from "next/server";
import { alphaAuthorized, alphaChallenge, alphaEnabled } from "./ai/alpha-access";

export function proxy(request: NextRequest) {
  if (!alphaEnabled()) return NextResponse.next();
  if (!alphaAuthorized(request.headers)) return alphaChallenge();
  if (request.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL("/workflow-test", request.url), {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  return NextResponse.next({ headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
}

export const config = {
  matcher: ["/", "/workflow-test", "/api/workflow-test", "/api/openrouter-test"],
};
