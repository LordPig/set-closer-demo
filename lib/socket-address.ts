import { AsyncLocalStorage } from "node:async_hooks";
import http from "node:http";

/**
 * The TCP peer that connected to this Node process.
 * `http.Server` looks up `emit` on the prototype, so wrapping it covers
 * later requests, including ones accepted before this file loaded.
 * HTTPS uses the same prototype chain.
 */
export const socketAddressStorage = new AsyncLocalStorage<string | null>();

type Emit = (event: string, ...args: unknown[]) => boolean;

let installed = false;

export function installSocketCapture(): void {
  if (installed) return;
  installed = true;
  const prototype = http.Server.prototype as unknown as { emit: Emit };
  const original = prototype.emit;
  prototype.emit = function (this: unknown, event: string, ...args: unknown[]) {
    if (event !== "request") return original.call(this, event, ...args);
    const req = args[0] as { socket?: { remoteAddress?: string | null } } | undefined;
    const address = req?.socket?.remoteAddress ?? null;
    return socketAddressStorage.run(address, () => original.call(this, event, ...args));
  };
}

/** Null when this call is not inside a captured HTTP request. That fails closed. */
export function currentSocketAddress(): string | null {
  const stored = socketAddressStorage.getStore();
  return stored === undefined ? null : stored;
}
