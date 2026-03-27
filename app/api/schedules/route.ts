import { NextRequest, NextResponse } from "next/server";
import {
  getAllSchedules,
  insertRecurringSchedule,
  deleteSchedule,
  toggleSchedule,
} from "@/lib/db/queries/rides";

export async function GET() {
  try {
    const schedules = getAllSchedules();
    return NextResponse.json({ schedules });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { label, type, day_of_week, hour, minute, origin_label, dest_label, ride_type } = body;

    if (
      typeof label !== "string" || !label.trim() ||
      typeof day_of_week !== "number" || day_of_week < 0 || day_of_week > 6 ||
      typeof hour !== "number" || hour < 0 || hour > 23 ||
      typeof minute !== "number" || minute < 0 || minute > 59 ||
      typeof origin_label !== "string" || !origin_label.trim() ||
      typeof dest_label !== "string" || !dest_label.trim()
    ) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }

    insertRecurringSchedule({
      label: label.trim(),
      type: type === "food" ? "food" : "ride",
      day_of_week,
      hour,
      minute,
      origin_label: origin_label.trim(),
      dest_label: dest_label.trim(),
      ride_type: ride_type ?? (type === "food" ? "swiggy" : "cab"),
      enabled: 1,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = parseInt(searchParams.get("id") ?? "", 10);
    if (isNaN(id)) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    deleteSchedule(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, enabled } = body;
    if (typeof id !== "number" || typeof enabled !== "boolean") {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    toggleSchedule(id, enabled);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
