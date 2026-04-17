import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Demo seeding is disabled — real data only. */
export async function POST() {
  return NextResponse.json({ disabled: true }, { status: 404 });
}
