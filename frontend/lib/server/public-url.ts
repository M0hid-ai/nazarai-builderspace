import type { NextRequest } from "next/server";

/**
 * Absolute URL on the host the visitor actually used. Behind Cloud Run the Next.js standalone server binds to
 * 0.0.0.0:8080, and request.url / nextUrl in route handlers carry that address, so redirects built from them break.
 * The Host / X-Forwarded-Host header is set by the platform's front end (Cloud Run, Vercel), not by page content.
 */
export function publicUrl(request: NextRequest, path: string): URL {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim();
  if (!host || host.startsWith("0.0.0.0")) return new URL(path, request.nextUrl.href);
  const proto = (request.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")).split(",")[0].trim();
  return new URL(path, `${proto}://${host}`);
}
