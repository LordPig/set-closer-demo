import { describe, expect, it } from "vitest";
import { currentSocketAddress, installSocketCapture, SOCKET_STORAGE_KEY } from "@/lib/socket-address";

describe("shared socket store", () => {
  it("reads an address recorded on globalThis, and is empty outside a request", () => {
    installSocketCapture();
    const store = (globalThis as Record<symbol, { run: (value: string, fn: () => void) => void }>)[SOCKET_STORAGE_KEY];
    let seen: string | null = "missing";
    store.run("::ffff:127.0.0.1", () => {
      seen = currentSocketAddress();
    });
    expect(seen).toBe("::ffff:127.0.0.1");
    expect(currentSocketAddress()).toBeNull();
  });
});
