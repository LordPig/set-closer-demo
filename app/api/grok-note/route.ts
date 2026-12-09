import { connection, NextResponse } from "next/server";
import { handleGrokNoteRequest } from "@/lib/grok-note";
import { currentSocketAddress } from "@/lib/socket-address";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await connection();
  const result = await handleGrokNoteRequest(request, { remoteAddress: currentSocketAddress() });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store", ...result.headers },
  });
}
