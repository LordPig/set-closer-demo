import { connection, NextResponse } from "next/server";
import { accessCookieHeader, passwordsMatch } from "@/lib/access";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await connection();
  const password = process.env.ACCESS_PASSWORD?.trim() ?? "";
  if (!password) {
    return NextResponse.json(
      { ok: false, message: "No access password is set on the server. Remote use stays on example data." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let given = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body.password === "string") given = body.password;
  } catch {
    given = "";
  }

  if (!given || given.length > 200 || !passwordsMatch(given, password)) {
    return NextResponse.json(
      { ok: false, message: "That password was not accepted." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const secure = new URL(request.url).protocol === "https:";
  return NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": accessCookieHeader(password, secure),
      },
    },
  );
}
