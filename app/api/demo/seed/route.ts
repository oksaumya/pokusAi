import { NextResponse } from "next/server";
import { seedIfEmpty } from "@/lib/seed";
import { getRideCountsBySource } from "@/lib/db/queries/rides";
import { getFoodCountsBySource } from "@/lib/db/queries/food";

export const runtime = "nodejs";

export async function POST() {
  try {
    seedIfEmpty();
    const rideCounts = getRideCountsBySource();
    const foodCounts = getFoodCountsBySource();
    return NextResponse.json({
      success: true,
      rides: rideCounts["seed"] ?? 0,
      orders: foodCounts["seed"] ?? 0,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
