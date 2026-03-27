import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { insertRecurringSchedule } from "@/lib/db/queries/rides";

export const runtime = "nodejs";

// GET — list all recurring schedules
export async function GET() {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM recurring_schedules ORDER BY day_of_week, hour, minute`)
    .all();
  return NextResponse.json({ schedules: rows });
}

// POST — create a new recurring schedule
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { label, day_of_week, hour, minute, origin_label, dest_label, ride_type } = body;

    if (!label || day_of_week === undefined || hour === undefined || minute === undefined) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    insertRecurringSchedule({
      label,
      day_of_week,
      hour,
      minute,
      origin_label: origin_label || "",
      dest_label: dest_label || "",
      ride_type: ride_type || "cab",
      enabled: 1,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// DELETE — delete a schedule by id (passed as query param)
export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  const db = getDb();
  db.prepare(`DELETE FROM recurring_schedules WHERE id = ?`).run(Number(id));
  return NextResponse.json({ ok: true });
}
