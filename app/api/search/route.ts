import { connection, NextResponse } from "next/server";
import { handleSearchRequest } from "@/lib/search-handler";

export async function POST(request: Request) {
  await connection();
  const result = await handleSearchRequest(request);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store", ...result.headers },
  });
}
