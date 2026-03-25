import { NextResponse } from "next/server";
import { getRecentFoodHistory } from "@/lib/db/queries/food";

export const runtime = "nodejs";

export async function GET() {
  try {
    const rows = getRecentFoodHistory(50);
    return NextResponse.json({ orders: rows });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
