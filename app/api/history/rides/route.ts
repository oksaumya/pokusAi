import { NextResponse } from "next/server";
import { getRecentRideHistory } from "@/lib/db/queries/rides";

export const runtime = "nodejs";

export async function GET() {
  try {
    const rows = getRecentRideHistory(50);
    return NextResponse.json({ rides: rows });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
