import { AsyncLocalStorage } from "node:async_hooks";
import http from "node:http";

/**
 * Next compiles instrumentation.ts and the route handlers as separate bundles.
 * A module-level AsyncLocalStorage in this file is therefore a different object
 * in each bundle: instrumentation records the peer, and the route always reads
 * empty. The store and the install flag live on globalThis under Symbol.for
 * keys so every copy shares them. Host and X-Forwarded-For are still ignored.
 *
 * Null when this call is not inside a captured request. That fails closed.
 */
export const SOCKET_STORAGE_KEY = Symbol.for("set-closer.socketAddressStorage");
const SOCKET_INSTALLED_KEY = Symbol.for("set-closer.socketCaptureInstalled");

type SharedBag = Record<symbol, AsyncLocalStorage<string | null> | true | undefined>;

type Emit = (event: string, ...args: unknown[]) => boolean;

function bag(): SharedBag {
  return globalThis as SharedBag;
}

function isStorage(value: unknown): value is AsyncLocalStorage<string | null> {
  if (!value || typeof value !== "object") return false;
  const candidate = value as AsyncLocalStorage<string | null>;
  return typeof candidate.getStore === "function" && typeof candidate.run === "function";
}

function sharedStorage(): AsyncLocalStorage<string | null> {
  const current = bag()[SOCKET_STORAGE_KEY];
  if (isStorage(current)) return current;
  const created = new AsyncLocalStorage<string | null>();
  bag()[SOCKET_STORAGE_KEY] = created;
  return created;
}

export function installSocketCapture(): void {
  if (bag()[SOCKET_INSTALLED_KEY] === true) return;
  bag()[SOCKET_INSTALLED_KEY] = true;
  sharedStorage();
  const prototype = http.Server.prototype as unknown as { emit: Emit };
  const original = prototype.emit;
  prototype.emit = function (this: unknown, event: string, ...args: unknown[]) {
    if (event !== "request") return original.call(this, event, ...args);
    const req = args[0] as { socket?: { remoteAddress?: string | null } } | undefined;
    const address = req?.socket?.remoteAddress ?? null;
    return sharedStorage().run(address, () => original.call(this, event, ...args));
  };
}

export function currentSocketAddress(): string | null {
  const stored = sharedStorage().getStore();
  return stored === undefined ? null : stored;
}
