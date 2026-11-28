import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, hasValidSession } from "@/lib/session";

const PUBLIC_PAGES = new Set(["/login"]);

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isRead = req.method === "GET" || req.method === "HEAD";

  // Only reads: a POST carrying a Server Action id would run that action on any route.
  if (isRead && PUBLIC_PAGES.has(pathname)) return NextResponse.next();
  if (await hasValidSession(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (!isRead || pathname.startsWith("/_next/")) {
    return new NextResponse(null, { status: 401 });
  }

  const login = req.nextUrl.clone();
  login.pathname = "/login";
  login.search = pathname === "/" ? "" : `?redirect=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(login);
}

export const config = {
  // _next/image is deliberately NOT excluded: every unauthenticated image request would add a cache file.
  matcher: ["/((?!_next/static/|api/backend/|favicon.ico$|robots.txt$).*)"],
};
