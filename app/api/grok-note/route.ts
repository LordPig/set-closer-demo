import { connection, NextResponse } from "next/server";
import { handleGrokNoteRequest } from "@/lib/grok-note";

export async function POST(request: Request) {
  await connection();
  const result = await handleGrokNoteRequest(request);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store", ...result.headers },
  });
}
