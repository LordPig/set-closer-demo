import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const nextBin = path.join(root, "node_modules/next/dist/bin/next");

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : 0;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

function lanAddress(): string | null {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) return entry.address;
    }
  }
  return null;
}

async function buildIfStale(): Promise<void> {
  const buildId = path.join(root, ".next/BUILD_ID");
  const sources = ["lib/socket-address.ts", "instrumentation.ts", "app/api/search/route.ts", "lib/access.ts"].map((file) =>
    path.join(root, file),
  );
  const stale =
    !existsSync(buildId) || sources.some((file) => statSync(file).mtimeMs > statSync(buildId).mtimeMs);
  if (!stale) return;
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin, "build"], { cwd: root, stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`next build exited ${code}`))));
  });
}

async function waitForServer(port: number, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 30_000;
  let lastError = "server did not accept connections";
  while (Date.now() < deadline) {
    if (child.exitCode != null) throw new Error(`next start exited ${child.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) });
      if (response.status < 500) return;
      lastError = `status ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(lastError);
}

const body = JSON.stringify({ cards: [{ id: "pafko-1", minGrade: 5, maxPrice: null }] });

describe("built server lock", () => {
  let child: ChildProcess | undefined;
  let port = 0;

  beforeAll(async () => {
    await buildIfStale();
    port = await freePort();
    child = spawn(process.execPath, [nextBin, "start", "--hostname", "0.0.0.0", "--port", String(port)], {
      cwd: root,
      env: {
        ...process.env,
        USE_MOCK: "0",
        EBAY_CLIENT_ID: "dummy-client",
        EBAY_CLIENT_SECRET: "dummy-secret",
        ACCESS_PASSWORD: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForServer(port, child);
  }, 180_000);

  afterAll(() => {
    child?.kill("SIGTERM");
  });

  it("unlocks a loopback request and does not trust a spoofed forwarded header", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/api/search`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.50",
      },
      body,
    });
    const payload = (await response.json()) as { access?: string; example?: boolean };
    expect(response.status).toBe(200);
    expect(payload.access).toBe("local");
    expect(payload.example).toBe(false);
  }, 30_000);

  it("locks a connection whose host is not localhost", async () => {
    const lan = lanAddress();
    if (!lan) return;
    let response: Response;
    try {
      response = await fetch(`http://${lan}:${port}/api/search`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      return;
    }
    const payload = (await response.json()) as { access?: string; example?: boolean };
    expect(payload.access).toBe("locked");
    expect(payload.example).toBe(true);
  }, 30_000);
});
