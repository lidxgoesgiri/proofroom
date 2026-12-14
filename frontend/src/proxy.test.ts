// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

function scriptSrc(csp: string): string {
  return csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src")) ?? "";
}

describe("proxy: per-request CSP nonce", () => {
  it("allows scripts by a fresh nonce instead of 'unsafe-inline', and hands the nonce to the render", () => {
    const first = proxy(new NextRequest("http://localhost:3000/review"));
    const second = proxy(new NextRequest("http://localhost:3000/review"));
    const csp = first.headers.get("Content-Security-Policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];

    expect(nonce).toBeTruthy();
    expect(scriptSrc(csp)).toContain("'strict-dynamic'");
    expect(scriptSrc(csp)).not.toContain("'unsafe-inline'");
    for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "connect-src 'self'"]) {
      expect(csp).toContain(directive);
    }
    // the request the page renders with carries the same nonce, so Next.js and the layout can use it
    expect(first.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(second.headers.get("Content-Security-Policy")).not.toContain(`'nonce-${nonce}'`);
  });

  it("skips API calls, static assets and prefetches", () => {
    const [{ source, missing }] = config.matcher;
    const runs = (path: string) => new RegExp(`^${source}$`).test(path);
    expect(runs("/")).toBe(true);
    expect(runs("/review")).toBe(true);
    for (const page of ["/api", "/apidocs", "/api-status"]) expect(runs(page)).toBe(true); // HTML 404s need a CSP too
    for (const path of ["/api/v1/health", "/_next/static/chunks/main.js", "/_next/image", "/favicon.ico", "/icon.png"]) {
      expect(runs(path)).toBe(false);
    }
    expect(missing.map((m) => m.key)).toEqual(["next-router-prefetch", "purpose"]);
  });
});
