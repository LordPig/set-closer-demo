import { createHmac, timingSafeEqual } from "node:crypto";
import { currentSocketAddress } from "@/lib/socket-address";

export const ACCESS_COOKIE = "set-closer-access";
export const ACCESS_HEADER = "x-set-closer-password";

export type AccessDecision = "local" | "granted" | "denied" | "rejected";

/**
 * Live eBay and Grok run only for a loopback socket, or for a remote caller
 * who presents ACCESS_PASSWORD. Host and X-Forwarded-For are not enough:
 * a caller can set both. The socket address is the peer of this process.
 *
 * Limits: if a reverse proxy on this same machine connects from 127.0.0.1
 * and also rewrites the request URL host to localhost, every visitor looks
 * local. Do not front the server that way. A proxy on another address looks
 * remote, which keeps the keys unused until the password is presented.
 * When no socket address was captured, the request is treated as remote.
 */
export function isLoopbackAddress(address: string | null | undefined): boolean {
  if (!address) return false;
  const normalized = address.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return normalized === "127.0.0.1" || normalized === "::1" || normalized === "::ffff:127.0.0.1";
}

export function isLocalRequestHost(request: Request): boolean {
  try {
    const host = new URL(request.url).hostname.toLowerCase().replace(/^\[|\]$/g, "");
    // `next start` and `next dev` listen on every interface by default and put
    // that bind address, 0.0.0.0 or ::, in the request URL. It is not the
    // caller's Host header. A remote socket is still rejected below.
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host === "::"
    );
  } catch {
    return false;
  }
}

function mac(value: string): Buffer {
  return createHmac("sha256", "set-closer-access").update(value).digest();
}

/** Fixed-length compare so the check does not stop at the first differing byte. */
export function passwordsMatch(given: string, expected: string): boolean {
  return timingSafeEqual(mac(given), mac(expected));
}

export function accessCookie(password: string): string {
  return createHmac("sha256", password).update("set-closer-access-v1").digest("hex");
}

function cookieMatches(cookie: string, password: string): boolean {
  const expected = Buffer.from(accessCookie(password));
  const given = Buffer.from(cookie);
  if (given.length !== expected.length) {
    timingSafeEqual(expected, expected);
    return false;
  }
  return timingSafeEqual(given, expected);
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const split = trimmed.indexOf("=");
    if (split === -1) continue;
    if (trimmed.slice(0, split) !== name) continue;
    const value = trimmed.slice(split + 1);
    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  }
  return null;
}

export function decideAccess(request: Request, remoteAddress: string | null = currentSocketAddress()): AccessDecision {
  if (isLoopbackAddress(remoteAddress) && isLocalRequestHost(request)) return "local";

  const password = process.env.ACCESS_PASSWORD?.trim() ?? "";
  if (!password) return "denied";

  const header = request.headers.get(ACCESS_HEADER);
  if (header != null && header.length > 0) {
    if (header.length > 200) return "rejected";
    return passwordsMatch(header, password) ? "granted" : "rejected";
  }

  const cookie = readCookie(request, ACCESS_COOKIE);
  if (cookie && cookieMatches(cookie, password)) return "granted";
  return "denied";
}

export function accessCookieHeader(password: string, secure: boolean): string {
  const parts = [
    `${ACCESS_COOKIE}=${accessCookie(password)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=43200",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
