import { NextResponse, type NextRequest } from "next/server";

/**
 * A fresh nonce on every page request: only scripts that carry it run, so the CSP needs no 'unsafe-inline' for
 * scripts. Next.js reads the nonce from the request's CSP header and puts it on its own scripts; the root layout
 * reads x-nonce for the theme script. Styles keep 'unsafe-inline' (Next.js and GSAP write inline styles).
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  // React uses eval in development only, to rebuild server error stacks in the browser.
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // pages only: API calls (/api/v1/*, rewritten to the backend), static files and link prefetches need no
      // nonce. Any other path, /apidocs included, renders HTML (at least the 404) and gets the policy.
      source: "/((?!api/v1/|_next/static|_next/image|favicon.ico|icon.png).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
